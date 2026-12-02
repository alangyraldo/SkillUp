// Catálogo de tutores compartido por buscar-tutor y perfil-tutor.
// Fuente de verdad: el backend (GET /api/tutores). localStorage solo se usa como caché.
// Se carga como script normal (no módulo) DESPUÉS de api.js y auth.js,
// y ANTES de buscar-tutor.js y perfil-tutor.js.

// Lista compartida. Empieza vacía y se llena desde el backend.
const tutores = [];

// Los ids reales del backend son numéricos. Los de ejemplo antiguos
// ("sofia-velez", etc.) no lo son, y se descartan.
function esIdReal(id) {
  return /^\d+$/.test(String(id));
}

// "LUNES" / "lunes" -> "Lunes"
function capitalizarTexto(texto) {
  const t = String(texto || "").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Arma la imagen del tutor: foto del backend o avatar con sus iniciales.
function fotoDelTutor(t, nombre) {
  const avatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(nombre)}`;
  const foto = t.foto;
  if (!foto || typeof foto !== "string") return avatar;
  if (foto.startsWith("data:") || foto.startsWith("http")) return foto;
  return `data:${t.fotoTipo || "image/jpeg"};base64,${foto}`;
}

// Convierte lo que devuelva el backend (si trae horarios) al formato del front.
function convertirHorarios(t, anterior) {
  if (Array.isArray(t.horarios) && t.horarios.length > 0) {
    return t.horarios.map((h, i) => ({
      id: `${t.id}-horario-${h.id ?? i + 1}`,
      dia: capitalizarTexto(h.diaSemana || h.dia),
      hora: String(h.horaInicio || h.hora || "").slice(0, 5),
      cuposIniciales: Number(h.cupos ?? 1),
      cuposDisponibles: Number(h.cuposDisponibles ?? h.cupos ?? 1),
      activo: h.activo ?? true
    }));
  }
  // Si el backend no trae horarios, se conservan los que ya había en la caché.
  return anterior.horarios || [];
}

// Lee la caché local (sin tutores de ejemplo antiguos) y actualiza la lista compartida.
function sincronizarTutoresDesdeStorage() {
  let catalogo = [];
  try {
    catalogo = JSON.parse(localStorage.getItem("skillup_tutores") || "[]");
  } catch (e) {
    catalogo = [];
  }
  if (!Array.isArray(catalogo)) catalogo = [];

  tutores.splice(0, tutores.length, ...catalogo.filter((t) => esIdReal(t.id)));
  return tutores;
}

// Pide los tutores reales al backend y REEMPLAZA la lista (no la mezcla).
async function cargarTutoresDesdeBackend() {
  const pagina = await apiRequest("/tutores?size=100&page=0");
  const listaJava = Array.isArray(pagina?.content)
    ? pagina.content
    : Array.isArray(pagina)
      ? pagina
      : [];

  let cache = [];
  try {
    cache = JSON.parse(localStorage.getItem("skillup_tutores") || "[]");
  } catch (e) {
    cache = [];
  }

  const tutoresReales = listaJava.map((t) => {
    const anterior = cache.find((l) => String(l.id) === String(t.id)) || {};
    const nombre =
      [t.usuario?.nombre, t.usuario?.apellido].filter(Boolean).join(" ") || "Tutor";
    const materia = t.materia?.nombre || "General";

    return {
      id: t.id,
      usuarioId: t.usuario?.id ?? null,
      nombre,
      materia,
      nivel: t.nivel || "Intermedio",
      precio: Number(t.precio ?? t.precioBase ?? 0),
      experiencia: t.experiencia || "",
      modalidad: capitalizarTexto(t.modalidad || "VIRTUAL"),
      foto: fotoDelTutor(t, nombre),
      rating: anterior.rating || 4.8,
      resenas: anterior.resenas || 0,
      idiomas: anterior.idiomas || ["Español"],
      habilidades: anterior.habilidades || [],
      descripcion: anterior.descripcion || `Tutor especializado en ${materia}.`,
      horarios: convertirHorarios(t, anterior)
    };
  });

  tutores.splice(0, tutores.length, ...tutoresReales);

  // Caché sin fotos (en base64 pesan mucho y pueden llenar localStorage).
  try {
    localStorage.setItem(
      "skillup_tutores",
      JSON.stringify(tutoresReales.map(({ foto, ...resto }) => resto))
    );
  } catch (e) {
    console.warn("No se pudo guardar la caché de tutores:", e);
  }

  return tutores;
}

// Al abrir la página, muestra de inmediato lo que haya en la caché.
sincronizarTutoresDesdeStorage();

// Detecta cambios realizados desde otra pestaña.
window.addEventListener("storage", (evento) => {
  if (evento.key === "skillup_tutores") {
    sincronizarTutoresDesdeStorage();
  }
});