import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AspectRatio,
  CameraCapabilitiesInfo,
  CameraDeviceOption,
  CameraMode,
  CameraSettings,
  CameraStatus,
  GeoCoordinatesSnapshot,
  ManualCameraValues,
} from '../types/camera';
import {
  RESOLUTION_DIMENSIONS,
  computeAspectCropRect,
  computeZoomBreakdown,
  getSupportedVideoMimeType,
  parseCapabilities,
} from '../utils/zoomEngine';

const EMPTY_CAPABILITIES: CameraCapabilitiesInfo = parseCapabilities(null);

const INITIAL_MANUAL_VALUES: ManualCameraValues = {
  focusMode: 'continuous',
  focusDistance: null,
  exposureCompensation: null,
  whiteBalanceMode: 'continuous',
  colorTemperature: null,
  iso: null,
  exposureTime: null,
  torch: false,
};

interface UseCameraEngineOptions {
  isCameraTabActive: boolean;
  settings: CameraSettings;
  mode: CameraMode;
}

export interface CapturedPhotoResult {
  blob: Blob;
  width: number;
  height: number;
  location: GeoCoordinatesSnapshot | null;
  cameraLabel: string;
}

export interface RecordedVideoResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
  width: number;
  height: number;
  cameraLabel: string;
}

export function useCameraEngine({
  isCameraTabActive,
  settings,
  mode,
}: UseCameraEngineOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingRafRef = useRef<number | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStartMsRef = useRef<number>(0);
  const audioStreamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDeviceOption[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>(settings.selectedDeviceId);
  const [activeFacing, setActiveFacing] = useState<'environment' | 'user'>(
    settings.preferredFacing
  );
  const [capabilities, setCapabilities] = useState<CameraCapabilitiesInfo>(EMPTY_CAPABILITIES);
  const [manualValues, setManualValues] = useState<ManualCameraValues>(INITIAL_MANUAL_VALUES);
  const [streamResolution, setStreamResolution] = useState<{ width: number; height: number } | null>(
    null
  );
  const [cameraLabel, setCameraLabel] = useState<string>('Device Camera');
  const [zoom, setZoomState] = useState<number>(1);
  const [userStopped, setUserStopped] = useState<boolean>(false);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const supportedVideoMime = useMemo(() => getSupportedVideoMimeType(), []);

  const zoomBreakdown = useMemo(
    () => computeZoomBreakdown(zoom, capabilities.zoom),
    [zoom, capabilities.zoom]
  );

  // Refs for live recording compositor loop so zoom/aspect changes reflect immediately in recorded video
  const digitalScaleRef = useRef<number>(zoomBreakdown.digitalScale);
  digitalScaleRef.current = zoomBreakdown.digitalScale;

  const stopAllTracks = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore stop errors during teardown
      }
    }
    if (recordingRafRef.current !== null) {
      cancelAnimationFrame(recordingRafRef.current);
      recordingRafRef.current = null;
    }
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    videoTrackRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsRecording(false);
    setRecordingSeconds(0);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== 'function') {
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cams = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => {
          const lower = (d.label || '').toLowerCase();
          let facingHint: 'environment' | 'user' | 'unknown' = 'unknown';
          if (lower.includes('back') || lower.includes('rear') || lower.includes('environment')) {
            facingHint = 'environment';
          } else if (lower.includes('front') || lower.includes('user') || lower.includes('facetime')) {
            facingHint = 'user';
          }
          return {
            deviceId: d.deviceId,
            label: d.label || `Camera ${idx + 1}`,
            facingHint,
          };
        });
      setDevices(cams);
    } catch {
      // Enumeration failed silently
    }
  }, []);

  const startCamera = useCallback(
    async (opts?: { deviceId?: string; facing?: 'environment' | 'user'; userInitiated?: boolean }) => {
      if (opts?.userInitiated) {
        setUserStopped(false);
      }

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        setStatus('unavailable');
        setErrorMessage(
          'This browser or context does not expose the MediaDevices camera API. Open via HTTPS on a supported browser.'
        );
        return;
      }

      stopAllTracks();
      setStatus('requesting');
      setErrorMessage(null);

      const targetDeviceId = opts?.deviceId !== undefined ? opts.deviceId : activeDeviceId;
      const targetFacing = opts?.facing ?? activeFacing;
      const dims = RESOLUTION_DIMENSIONS[settings.resolution];

      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: dims.width },
        height: { ideal: dims.height },
      };

      if (targetDeviceId) {
        videoConstraints.deviceId = { exact: targetDeviceId };
      } else {
        videoConstraints.facingMode = { ideal: targetFacing };
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });
      } catch (firstErr) {
        // Retry with relaxed constraints if exact deviceId or high-res failed
        if (targetDeviceId || settings.resolution !== 'hd') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: targetDeviceId
                ? { deviceId: { ideal: targetDeviceId } }
                : { facingMode: { ideal: targetFacing } },
              audio: false,
            });
          } catch (fallbackErr) {
            firstErr = fallbackErr;
          }
        }

        if (!stream) {
          const err = firstErr as DOMException | Error;
          const name = err?.name || '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setStatus('permission-denied');
            setErrorMessage(
              'Camera access was denied. Grant camera permission in your browser site settings and tap Retry.'
            );
          } else if (
            name === 'NotFoundError' ||
            name === 'DevicesNotFoundError' ||
            name === 'OverconstrainedError'
          ) {
            setStatus('unavailable');
            setErrorMessage(
              'No accessible camera hardware was detected on this device or browser session.'
            );
          } else if (name === 'NotReadableError' || name === 'TrackStartError') {
            setStatus('error');
            setErrorMessage(
              'The camera sensor is currently in use by another application or tab.'
            );
          } else {
            setStatus('error');
            setErrorMessage(err?.message || 'Unable to start camera stream.');
          }
          await refreshDevices();
          return;
        }
      }

      streamRef.current = stream;
      const track = stream.getVideoTracks()[0] ?? null;
      videoTrackRef.current = track;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          await videoRef.current.play();
        } catch {
          // Autoplay promise may reject if tab backgrounded
        }
      }

      if (track) {
        setCameraLabel(track.label || 'Device Camera');
        const rawCaps =
          typeof track.getCapabilities === 'function'
            ? (track.getCapabilities() as unknown as Record<string, unknown>)
            : {};
        const parsed = parseCapabilities(rawCaps);
        setCapabilities(parsed);

        const trackSettings =
          typeof track.getSettings === 'function'
            ? (track.getSettings() as MediaTrackSettings & Record<string, unknown>)
            : ({} as MediaTrackSettings & Record<string, unknown>);

        if (trackSettings.width && trackSettings.height) {
          setStreamResolution({ width: trackSettings.width, height: trackSettings.height });
        }
        if (typeof trackSettings.deviceId === 'string') {
          setActiveDeviceId(trackSettings.deviceId);
        }
        if (trackSettings.facingMode === 'user' || trackSettings.facingMode === 'environment') {
          setActiveFacing(trackSettings.facingMode);
        }

        const initialManual: ManualCameraValues = {
          focusMode: trackSettings.focusMode === 'manual' ? 'manual' : 'continuous',
          focusDistance:
            typeof trackSettings.focusDistance === 'number'
              ? trackSettings.focusDistance
              : parsed.focusDistance?.min ?? null,
          exposureCompensation:
            typeof trackSettings.exposureCompensation === 'number'
              ? trackSettings.exposureCompensation
              : parsed.exposureCompensation
                ? 0
                : null,
          whiteBalanceMode:
            trackSettings.whiteBalanceMode === 'manual' ? 'manual' : 'continuous',
          colorTemperature:
            typeof trackSettings.colorTemperature === 'number'
              ? trackSettings.colorTemperature
              : parsed.colorTemperature
                ? Math.round((parsed.colorTemperature.min + parsed.colorTemperature.max) / 2)
                : null,
          iso:
            typeof trackSettings.iso === 'number'
              ? trackSettings.iso
              : parsed.iso?.min ?? null,
          exposureTime:
            typeof trackSettings.exposureTime === 'number'
              ? trackSettings.exposureTime
              : parsed.exposureTime?.min ?? null,
          torch: Boolean(settings.defaultTorch && parsed.torch),
        };
        setManualValues(initialManual);

        if (settings.defaultTorch && parsed.torch) {
          try {
            await track.applyConstraints({
              advanced: [{ torch: true } as MediaTrackConstraintSet],
            });
          } catch {
            // Torch unsupported in current state
          }
        }
      }

      setStatus('active');
      await refreshDevices();
    },
    [activeDeviceId, activeFacing, refreshDevices, settings.defaultTorch, settings.resolution, stopAllTracks]
  );

  const stopCamera = useCallback(() => {
    setUserStopped(true);
    stopAllTracks();
    setStatus('stopped');
  }, [stopAllTracks]);

  // Lifecycle: automatically start when CAMERA tab is active and not manually stopped;
  // strictly stop camera tracks whenever leaving the camera tab or unmounting!
  useEffect(() => {
    if (isCameraTabActive && !userStopped) {
      void startCamera();
    } else {
      stopAllTracks();
      if (!isCameraTabActive && status === 'active') {
        setStatus('idle');
      }
    }
    return () => {
      stopAllTracks();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCameraTabActive, settings.resolution, settings.selectedDeviceId]);

  const switchFacing = useCallback(async () => {
    const nextFacing = activeFacing === 'environment' ? 'user' : 'environment';
    setActiveFacing(nextFacing);
    setActiveDeviceId('');
    setZoomState(1);

    // Try matching enumerated device if available
    const matched = devices.find((d) => d.facingHint === nextFacing);
    await startCamera({
      deviceId: matched ? matched.deviceId : '',
      facing: nextFacing,
      userInitiated: true,
    });
  }, [activeFacing, devices, startCamera]);

  const selectDevice = useCallback(
    async (deviceId: string) => {
      setActiveDeviceId(deviceId);
      setZoomState(1);
      await startCamera({ deviceId, userInitiated: true });
    },
    [startCamera]
  );

  const setZoom = useCallback(
    async (nextZoom: number) => {
      const breakdown = computeZoomBreakdown(nextZoom, capabilities.zoom);
      setZoomState(breakdown.totalZoom);

      const track = videoTrackRef.current;
      if (track && capabilities.zoom) {
        try {
          await track.applyConstraints({
            advanced: [{ zoom: breakdown.hardwareZoom } as MediaTrackConstraintSet],
          });
        } catch {
          // Hardware zoom constraint ignored by driver; digital fallback still active
        }
      }
    },
    [capabilities.zoom]
  );

  const updateManualControl = useCallback(
    async (patch: Partial<ManualCameraValues>) => {
      setManualValues((prev) => ({ ...prev, ...patch }));
      const track = videoTrackRef.current;
      if (!track) return;

      const advancedConstraint: Record<string, unknown> = {};
      if (patch.torch !== undefined && capabilities.torch) {
        advancedConstraint.torch = patch.torch;
      }
      if (patch.focusMode !== undefined && capabilities.focusModes.includes(patch.focusMode)) {
        advancedConstraint.focusMode = patch.focusMode;
      }
      if (patch.focusDistance !== undefined && patch.focusDistance !== null && capabilities.focusDistance) {
        advancedConstraint.focusMode = 'manual';
        advancedConstraint.focusDistance = patch.focusDistance;
      }
      if (
        patch.exposureCompensation !== undefined &&
        patch.exposureCompensation !== null &&
        capabilities.exposureCompensation
      ) {
        advancedConstraint.exposureCompensation = patch.exposureCompensation;
      }
      if (
        patch.whiteBalanceMode !== undefined &&
        capabilities.whiteBalanceModes.includes(patch.whiteBalanceMode)
      ) {
        advancedConstraint.whiteBalanceMode = patch.whiteBalanceMode;
      }
      if (
        patch.colorTemperature !== undefined &&
        patch.colorTemperature !== null &&
        capabilities.colorTemperature
      ) {
        advancedConstraint.whiteBalanceMode = 'manual';
        advancedConstraint.colorTemperature = patch.colorTemperature;
      }
      if (patch.iso !== undefined && patch.iso !== null && capabilities.iso) {
        advancedConstraint.iso = patch.iso;
      }
      if (patch.exposureTime !== undefined && patch.exposureTime !== null && capabilities.exposureTime) {
        advancedConstraint.exposureMode = 'manual';
        advancedConstraint.exposureTime = patch.exposureTime;
      }

      if (Object.keys(advancedConstraint).length === 0) return;
      try {
        await track.applyConstraints({
          advanced: [advancedConstraint as MediaTrackConstraintSet],
        });
      } catch {
        // Hardware rejected specific manual constraint combination
      }
    },
    [capabilities]
  );

  const triggerAutoFocus = useCallback(async () => {
    const track = videoTrackRef.current;
    if (!track || capabilities.focusModes.length === 0) return;

    const targetMode = capabilities.focusModes.includes('single-shot')
      ? 'single-shot'
      : capabilities.focusModes.includes('continuous')
        ? 'continuous'
        : null;
    if (!targetMode) return;

    try {
      await track.applyConstraints({
        advanced: [{ focusMode: targetMode } as MediaTrackConstraintSet],
      });
      setManualValues((prev) => ({ ...prev, focusMode: 'continuous' }));
    } catch {
      // Ignore unsupported single-shot trigger
    }
  }, [capabilities.focusModes]);

  const getCurrentLocation = useCallback(async (): Promise<GeoCoordinatesSnapshot | null> => {
    if (!settings.saveLocation || !navigator.geolocation) return null;
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: Math.round(pos.coords.latitude * 1e6) / 1e6,
            longitude: Math.round(pos.coords.longitude * 1e6) / 1e6,
            accuracy: Math.round(pos.coords.accuracy),
          }),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 2500, maximumAge: 60000 }
      );
    });
  }, [settings.saveLocation]);

  const capturePhoto = useCallback(
    async (aspectRatio: AspectRatio): Promise<CapturedPhotoResult | null> => {
      const video = videoRef.current;
      if (!video || status !== 'active' || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }

      const crop = computeAspectCropRect(
        video.videoWidth,
        video.videoHeight,
        aspectRatio,
        zoomBreakdown.digitalScale
      );

      const canvas = document.createElement('canvas');
      canvas.width = crop.outWidth;
      canvas.height = crop.outHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const shouldMirror = activeFacing === 'user' && settings.mirrorFrontCamera;

      const drawFrame = (targetCtx: CanvasRenderingContext2D) => {
        targetCtx.save();
        if (shouldMirror) {
          targetCtx.translate(crop.outWidth, 0);
          targetCtx.scale(-1, 1);
        }
        targetCtx.drawImage(
          video,
          crop.sx,
          crop.sy,
          crop.sw,
          crop.sh,
          0,
          0,
          crop.outWidth,
          crop.outHeight
        );
        targetCtx.restore();
      };

      if (mode === 'night') {
        // Real multi-frame computational exposure averaging (3 frames) to reduce low-light noise
        drawFrame(ctx);
        const accum = ctx.getImageData(0, 0, crop.outWidth, crop.outHeight);
        const sums = new Float32Array(accum.data.length);
        for (let i = 0; i < accum.data.length; i++) sums[i] = accum.data[i];

        const frames = 3;
        for (let f = 1; f < frames; f++) {
          await new Promise((r) => setTimeout(r, 55));
          drawFrame(ctx);
          const next = ctx.getImageData(0, 0, crop.outWidth, crop.outHeight);
          for (let i = 0; i < next.data.length; i++) {
            sums[i] += next.data[i];
          }
        }
        for (let i = 0; i < accum.data.length; i += 4) {
          // Gentle low-light shadow lift + multi-frame average
          accum.data[i] = Math.min(255, Math.round((sums[i] / frames) * 1.08));
          accum.data[i + 1] = Math.min(255, Math.round((sums[i + 1] / frames) * 1.08));
          accum.data[i + 2] = Math.min(255, Math.round((sums[i + 2] / frames) * 1.08));
        }
        ctx.putImageData(accum, 0, 0);
      } else {
        drawFrame(ctx);
      }

      const [blob, location] = await Promise.all([
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94)),
        getCurrentLocation(),
      ]);

      if (!blob) return null;
      return {
        blob,
        width: crop.outWidth,
        height: crop.outHeight,
        location,
        cameraLabel,
      };
    },
    [
      activeFacing,
      cameraLabel,
      getCurrentLocation,
      mode,
      settings.mirrorFrontCamera,
      status,
      zoomBreakdown.digitalScale,
    ]
  );

  const startRecording = useCallback(
    async (aspectRatio: AspectRatio): Promise<boolean> => {
      const video = videoRef.current;
      const baseStream = streamRef.current;
      if (!video || !baseStream || status !== 'active' || isRecording) {
        return false;
      }
      if (typeof MediaRecorder === 'undefined') {
        setRecordingError('Video recording (MediaRecorder API) is not supported in this browser.');
        return false;
      }

      setRecordingError(null);
      recordingChunksRef.current = [];

      const initialCrop = computeAspectCropRect(
        video.videoWidth || 1280,
        video.videoHeight || 720,
        aspectRatio,
        zoomBreakdown.digitalScale
      );

      // Build canvas compositor stream so recorded video respects digital zoom & aspect ratio
      let recordStream: MediaStream;
      let outW = initialCrop.outWidth;
      let outH = initialCrop.outHeight;

      const recCanvas = document.createElement('canvas');
      recCanvas.width = outW;
      recCanvas.height = outH;
      const recCtx = recCanvas.getContext('2d');

      if (recCtx && typeof recCanvas.captureStream === 'function') {
        const shouldMirror = activeFacing === 'user' && settings.mirrorFrontCamera;
        const renderLoop = () => {
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            const crop = computeAspectCropRect(
              video.videoWidth,
              video.videoHeight,
              aspectRatio,
              digitalScaleRef.current
            );
            recCtx.save();
            if (shouldMirror) {
              recCtx.translate(outW, 0);
              recCtx.scale(-1, 1);
            }
            recCtx.drawImage(video, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, outW, outH);
            recCtx.restore();
          }
          recordingRafRef.current = requestAnimationFrame(renderLoop);
        };
        renderLoop();

        recordStream = recCanvas.captureStream(30);
      } else {
        recordStream = new MediaStream(baseStream.getVideoTracks());
        outW = video.videoWidth;
        outH = video.videoHeight;
      }

      // Optionally attach microphone audio if permitted
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        audioStreamRef.current = audioStream;
        audioStream.getAudioTracks().forEach((track) => recordStream.addTrack(track));
      } catch {
        // Proceed with video-only recording when mic is unavailable or denied
      }

      try {
        const options: MediaRecorderOptions = {};
        if (supportedVideoMime) {
          options.mimeType = supportedVideoMime;
        }
        const recorder = new MediaRecorder(recordStream, options);
        recorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordingChunksRef.current.push(ev.data);
          }
        };

        recordingStartMsRef.current = Date.now();
        setRecordingSeconds(0);
        setIsRecording(true);

        recordingTimerRef.current = window.setInterval(() => {
          setRecordingSeconds(Math.floor((Date.now() - recordingStartMsRef.current) / 1000));
        }, 500);

        recorder.start(500);
        return true;
      } catch (err) {
        if (recordingRafRef.current !== null) {
          cancelAnimationFrame(recordingRafRef.current);
          recordingRafRef.current = null;
        }
        setRecordingError(
          err instanceof Error ? err.message : 'Could not initialize video encoder.'
        );
        return false;
      }
    },
    [
      activeFacing,
      isRecording,
      settings.mirrorFrontCamera,
      status,
      supportedVideoMime,
      zoomBreakdown.digitalScale,
    ]
  );

  const stopRecording = useCallback(async (): Promise<RecordedVideoResult | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      setIsRecording(false);
      return null;
    }

    return new Promise((resolve) => {
      recorder.onstop = () => {
        if (recordingRafRef.current !== null) {
          cancelAnimationFrame(recordingRafRef.current);
          recordingRafRef.current = null;
        }
        if (recordingTimerRef.current !== null) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        if (audioStreamRef.current) {
          audioStreamRef.current.getTracks().forEach((t) => t.stop());
          audioStreamRef.current = null;
        }

        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartMsRef.current) / 1000)
        );
        const mime = recorder.mimeType || supportedVideoMime || 'video/webm';
        const blob = new Blob(recordingChunksRef.current, { type: mime });
        recordingChunksRef.current = [];
        setIsRecording(false);
        setRecordingSeconds(0);

        resolve({
          blob,
          mimeType: mime,
          durationSec,
          width: streamResolution?.width || 1280,
          height: streamResolution?.height || 720,
          cameraLabel,
        });
      };

      try {
        recorder.stop();
      } catch {
        setIsRecording(false);
        resolve(null);
      }
    });
  }, [cameraLabel, streamResolution, supportedVideoMime]);

  return {
    videoRef,
    status,
    errorMessage,
    devices,
    activeDeviceId,
    activeFacing,
    capabilities,
    manualValues,
    streamResolution,
    cameraLabel,
    zoom,
    zoomBreakdown,
    isRecording,
    recordingSeconds,
    recordingError,
    supportedVideoMime,
    startCamera,
    stopCamera,
    switchFacing,
    selectDevice,
    setZoom,
    updateManualControl,
    triggerAutoFocus,
    capturePhoto,
    startRecording,
    stopRecording,
  };
}
