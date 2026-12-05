const SDK = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
export const CONNECTIONS = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17]
];
export function drawHand(ctx, hands, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = '#c9ffe5';
  ctx.lineWidth = 2;
  for (const lm of hands) {
    for (const [a, b] of CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(lm[a].x * width, lm[a].y * height);
      ctx.lineTo(lm[b].x * width, lm[b].y * height);
      ctx.stroke();
    }
    ctx.fillStyle = '#f6dfbd';
    for (const p of lm) {
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
export class Camera {
  constructor(video, bus, rules) {
    this.video = video;
    this.bus = bus;
    this.rules = rules;
    this.status = 'off';
    this.generation = 0;
    this.raf = 0;
    this.stream = null;
    this.detector = null;
  }
  setStatus(status, message) {
    this.status = status;
    this.bus.emit('camera', {
      status,
      message
    });
  }
  async start() {
    if (['active', 'loading'].includes(this.status)) return;
    // El reconocimiento de manos se descarga de internet: sin conexión, se dice antes de pedir la cámara.
    if (navigator.onLine === false) {
      this.setStatus('error', 'Sin conexión, la cámara no puede cargar el reconocimiento de manos. Todo lo demás funciona con ratón, teclado o el dedo.');
      return;
    }
    const generation = ++this.generation;
    this.setStatus('loading', 'Preparando cámara…');
    try {
      if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error(
        'Abre Onhands en localhost o mediante HTTPS para activar la cámara.');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          width: {
            ideal: 640
          },
          height: {
            ideal: 480
          },
          facingMode: 'user'
        }
      });
      if (generation !== this.generation) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }
      this.stream = stream;
      this.setStatus('loading', 'Cargando reconocimiento…');
      const {
        HandLandmarker,
        FilesetResolver
      } = await import(`${SDK}/vision_bundle.mjs`);
      const vision = await FilesetResolver.forVisionTasks(`${SDK}/wasm`);
      if (generation !== this.generation) return;
      const options = delegate => ({
        baseOptions: {
          modelAssetPath: MODEL,
          delegate
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: .6,
        minTrackingConfidence: .6
      });
      let detector;
      try {
        detector = await HandLandmarker.createFromOptions(vision, options('GPU'));
      } catch {
        detector = await HandLandmarker.createFromOptions(vision, options('CPU'));
      }
      if (generation !== this.generation) {
        detector.close();
        return;
      }
      this.detector = detector;
      this.video.srcObject = stream;
      await this.video.play();
      if (generation !== this.generation) return;
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        if (this.status === 'active') this.stop();
      }, {
        once: true
      });
      this.lastFrame = -1;
      this.lastTime = 0;
      this.setStatus('active', 'Cámara activa');
      this.loop();
    } catch (err) {
      if (generation !== this.generation) return;
      this.stop();
      const messages = {
        NotAllowedError: 'La cámara está bloqueada. Puedes seguir con ratón y teclado, o permitirla desde el navegador.',
        NotFoundError: 'No se encontró una cámara conectada.',
        NotReadableError: 'La cámara está ocupada por otra aplicación.'
      };
      this.setStatus('error', messages[err.name] || (err.message?.includes('HTTPS') ? err.message :
        'No se pudo cargar el reconocimiento. Comprueba tu conexión e inténtalo otra vez.'));
    }
  }
  loop() {
    if (this.status !== 'active') return;
    const time = performance.now();
    if (!document.hidden && this.video.readyState >= 2 && this.video.currentTime !== this.lastFrame && time - this
      .lastTime >= 42) {
      this.lastTime = time;
      this.lastFrame = this.video.currentTime;
      try {
        const result = this.detector.detectForVideo(this.video, time),
          hands = result.landmarks || [];
        this.rules.process(hands, result.handedness || result.handednesses || [], time);
        this.bus.emit('landmarks', {
          hands,
          time
        });
      } catch {
        this.stop();
        this.setStatus('error', 'El reconocimiento se ha detenido. Puedes volver a activar la cámara.');
        return;
      }
    }
    this.raf = requestAnimationFrame(() => this.loop());
  }
  stop() {
    ++this.generation;
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
    this.video.pause();
    this.video.srcObject = null;
    this.detector?.close();
    this.detector = null;
    this.rules.reset();
    this.bus.emit('hands', {
      points: [],
      label: 'Cámara apagada'
    });
    this.bus.emit('landmarks', {
      hands: [],
      time: performance.now()
    });
    this.setStatus('off', 'Cámara apagada');
  }
}
