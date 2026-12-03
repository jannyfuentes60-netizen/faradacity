import { AudioEngine } from "../engine/audio-engine.js";

const engine = new AudioEngine();
const $ = selector => document.querySelector(selector);
const trackList = $("#track-list");
const fileInput = $("#audio-files");
const playButton = $("#play");
const timeDisplay = $("#time");
const selectionDisplay = $("#selection");
const toast = $("#toast");
let activeTrackId = null;
let dragStart = null;
let toastTimer = 0;

function notify(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2300);
}
function formatTime(seconds) {
  const value = Math.max(0, seconds || 0);
  const min = Math.floor(value / 60);
  const sec = Math.floor(value % 60);
  const ms = Math.floor((value % 1) * 100);
  return `${String(min).padStart(2,"0")}:${String(sec).padStart(2,"0")}.${String(ms).padStart(2,"0")}`;
}
function updateReadouts() {
  timeDisplay.textContent = formatTime(engine.playhead) + " / " + formatTime(engine.duration);
  selectionDisplay.textContent = formatTime(engine.selection.start) + " → " + formatTime(engine.selection.end);
}
function drawTrack(track, canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = Math.max(1, Math.floor(rect.width * dpr));
  const height = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, width, height);
  const peaks = engine.getPeaks(track.id, Math.max(1, Math.floor(width / 2)));
  const center = height / 2;
  const color = ({violet:"#b79aff",coral:"#ffad91",blue:"#8fd5f2",mint:"#9de5c5"})[track.color] || "#b79aff";
  ctx.strokeStyle = color;
  ctx.globalAlpha = .86;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath();
  peaks.forEach((peak, i) => {
    const x = i * width / peaks.length;
    const top = center - Math.max(1, Math.abs(peak.max) * (height * .42));
    const bottom = center + Math.max(1, Math.abs(peak.min) * (height * .42));
    ctx.moveTo(x, top); ctx.lineTo(x, bottom);
  });
  ctx.stroke();
  ctx.globalAlpha = 1;
  const duration = Math.max(engine.duration, .001);
  const startX = engine.selection.start / duration * width;
  const endX = engine.selection.end / duration * width;
  if (endX > startX) {
    ctx.fillStyle = "#b79aff24";
    ctx.fillRect(startX, 0, endX - startX, height);
    ctx.strokeStyle = "#c9b4ff99";
    ctx.lineWidth = 1;
    ctx.strokeRect(startX, .5, endX - startX, height - 1);
  }
  const cursorX = engine.playhead / duration * width;
  ctx.strokeStyle = "#fff";
  ctx.globalAlpha = .8;
  ctx.beginPath(); ctx.moveTo(cursorX, 0); ctx.lineTo(cursorX, height); ctx.stroke();
  ctx.globalAlpha = 1;
}
function redrawWaveforms() {
  document.querySelectorAll("canvas.wave").forEach(canvas => {
    const track = engine.getTrack(canvas.dataset.track);
    if (track) drawTrack(track, canvas);
  });
}
function renderTracks() {
  if (!engine.tracks.length) {
    trackList.innerHTML = `<div class="empty"><div><div class="empty-icon">⌁</div><strong>Tu sesión empieza aquí</strong><p>Importa un archivo de audio para crear tu primera pista. El procesamiento se realiza en este navegador.</p><button class="btn primary" id="empty-import">＋ Importar audio</button></div></div>`;
    $("#empty-import")?.addEventListener("click", () => fileInput.click());
    activeTrackId = null;
    updateReadouts();
    return;
  }
  if (!engine.getTrack(activeTrackId)) activeTrackId = engine.tracks[0].id;
  trackList.innerHTML = engine.tracks.map(track => `
    <article class="track" data-id="${track.id}">
      <div class="track-head">
        <div class="track-name"><i class="track-dot ${track.color}"></i><span>${escapeHtml(track.name)}</span></div>
        <div class="track-controls">
          <button class="mini ${track.muted ? "active" : ""}" data-action="mute" title="Silenciar">M</button>
          <button class="mini" data-action="remove" title="Eliminar pista">×</button>
        </div>
      </div>
      <div class="wave-wrap"><canvas class="wave" data-track="${track.id}" aria-label="Forma de onda de ${escapeHtml(track.name)}"></canvas></div>
      <div class="track-foot"><span>GANANCIA</span><input type="range" min="0" max="2" step=".01" value="${track.gain}" data-action="gain" aria-label="Ganancia"><span>${Math.round(track.gain*100)}%</span><span class="spacer"></span><span>${formatTime(track.buffer.duration)}</span></div>
    </article>`).join("");
  trackList.querySelectorAll(".track").forEach(card => {
    const id = card.dataset.id;
    const canvas = card.querySelector("canvas");
    drawTrack(engine.getTrack(id), canvas);
    card.querySelector('[data-action="mute"]').addEventListener("click", () => engine.setTrackMuted(id, !engine.getTrack(id).muted));
    card.querySelector('[data-action="remove"]').addEventListener("click", () => {
      engine.removeTrack(id);
      notify("Pista eliminada");
    });
    card.querySelector('[data-action="gain"]').addEventListener("input", event => {
      engine.setTrackGain(id, event.target.value);
      event.target.nextElementSibling.textContent = Math.round(Number(event.target.value)*100) + "%";
    });
    canvas.addEventListener("pointerdown", event => {
      if (!engine.duration) return;
      const rect = canvas.getBoundingClientRect();
      const time = Math.max(0, Math.min(engine.duration, (event.clientX - rect.left) / rect.width * engine.duration));
      dragStart = time;
      activeTrackId = id;
      engine.seek(time);
      engine.setSelection(time, time);
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
      if (dragStart === null || !canvas.hasPointerCapture(event.pointerId)) return;
      const rect = canvas.getBoundingClientRect();
      const time = Math.max(0, Math.min(engine.duration, (event.clientX - rect.left) / rect.width * engine.duration));
      engine.setSelection(dragStart, time);
    });
    const finish = () => { dragStart = null; };
    canvas.addEventListener("pointerup", finish);
    canvas.addEventListener("pointercancel", finish);
  });
  updateReadouts();
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

fileInput.addEventListener("change", async event => {
  const files = [...event.target.files || []];
  for (const file of files) {
    try {
      const track = await engine.importFile(file);
      activeTrackId = track.id;
      notify("Audio importado: " + file.name);
    } catch (error) {
      console.error(error);
      notify("No se pudo abrir " + file.name);
    }
  }
  event.target.value = "";
});
$("#import").addEventListener("click", () => fileInput.click());
playButton.addEventListener("click", async () => {
  if (engine.playing) { engine.pause(); return; }
  try { await engine.play({ from: engine.playhead }); }
  catch (error) { notify(error.message || "No se pudo reproducir"); }
});
$("#stop").addEventListener("click", () => { engine.stop(); engine.seek(0); });
$("#undo").addEventListener("click", () => notify(engine.undo() ? "Cambio deshecho" : "No hay cambios para deshacer"));
$("#export").addEventListener("click", async () => {
  try {
    const blob = await engine.exportWav();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "faradacity-export.wav"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    notify("Exportación WAV preparada");
  } catch (error) { notify(error.message); }
});
$("#cut").addEventListener("click", () => notify(engine.cut(activeTrackId) ? "Selección cortada" : "Selecciona un fragmento primero"));
$("#copy").addEventListener("click", () => notify(engine.copy(activeTrackId) ? "Selección copiada" : "Selecciona un fragmento primero"));
$("#paste").addEventListener("click", () => notify(engine.paste(activeTrackId) ? "Audio pegado" : "No hay audio copiado"));
$("#delete").addEventListener("click", () => notify(engine.deleteSelection(activeTrackId) ? "Selección eliminada" : "Selecciona un fragmento primero"));
$("#trim").addEventListener("click", () => notify(engine.trimToSelection(activeTrackId) ? "Pista ajustada a la selección" : "Selecciona el fragmento que quieres conservar"));
$("#normalize").addEventListener("click", () => notify(engine.normalize(activeTrackId) ? "Pista normalizada" : "No se pudo normalizar"));
$("#fade-in").addEventListener("click", () => notify(engine.fade(activeTrackId, "in") ? "Fundido de entrada aplicado" : "No se pudo aplicar el fundido"));
$("#fade-out").addEventListener("click", () => notify(engine.fade(activeTrackId, "out") ? "Fundido de salida aplicado" : "No se pudo aplicar el fundido"));
$("#clear-selection").addEventListener("click", () => engine.setSelection(engine.playhead, engine.playhead));

engine.addEventListener("trackschange", renderTracks);
engine.addEventListener("durationchange", () => { renderTracks(); updateReadouts(); });
engine.addEventListener("selectionchange", () => { updateReadouts(); redrawWaveforms(); });
engine.addEventListener("playhead", () => { updateReadouts(); redrawWaveforms(); });
engine.addEventListener("playstate", event => { playButton.textContent = event.detail.playing ? "Ⅱ" : "▶"; });
window.addEventListener("resize", redrawWaveforms, { passive: true });
window.addEventListener("beforeunload", () => engine.destroy());
engine.enableWasm().then(loaded => {
  if (loaded) notify("Motor DSP WebAssembly activo");
  else notify("Motor web activo · WASM pendiente de compilar");
});
renderTracks();
