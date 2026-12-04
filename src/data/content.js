export const cards = [{
    "id": "active",
    "topic": "Método de estudio",
    "question": "¿Qué diferencia hay entre reconocer una respuesta y recordarla?",
    "answer": "Reconocer es identificar algo al verlo. Recordar es recuperar la información sin tenerla delante. Intenta responder antes de revelar la tarjeta."
  },
  {
    "id": "review",
    "topic": "Método de estudio",
    "question": "¿Qué hago con una tarjeta que todavía no puedo explicar?",
    "answer": "La marco para repasar, reviso la explicación y vuelvo a intentarlo después de otras ideas. El objetivo es comprenderla y recuperarla con mis palabras."
  },
  {
    "id": "java-interface",
    "topic": "Java",
    "question": "¿Qué representa una interfaz?",
    "answer": "Un contrato que define operaciones que una clase debe ofrecer. Permite programar contra una abstracción y cambiar la implementación sin cambiar a quien la utiliza."
  },
  {
    "id": "transaction",
    "topic": "Bases de datos",
    "question": "¿Para qué sirve una transacción?",
    "answer": "Para agrupar operaciones que deben confirmarse juntas o deshacerse juntas si algo falla. Por ejemplo, registrar un movimiento y actualizar un saldo de forma coherente."
  },
  {
    "id": "foreign-key",
    "topic": "Bases de datos",
    "question": "¿Qué garantiza una clave foránea?",
    "answer": "Que una referencia apunte a un registro existente de otra tabla, según las reglas de integridad definidas. Ayuda a mantener coherentes las relaciones entre entidades."
  },
  {
    "id": "gradient",
    "topic": "Machine Learning",
    "question": "¿Por qué el descenso de gradiente avanza en dirección contraria al gradiente?",
    "code": "w = w − α · ∇J(w)",
    "answer": "El gradiente apunta hacia el mayor aumento local del coste. Avanzar en sentido contrario, con un paso adecuado, permite reducirlo."
  },
  {
    "id": "overfitting",
    "topic": "Machine Learning",
    "question": "¿Qué señal sugiere que un modelo está sobreajustando?",
    "answer": "Un error bajo en entrenamiento y alto en datos nuevos. Conviene revisar la complejidad, la regularización y la separación de los datos de evaluación."
  },
  {
    "id": "tests",
    "topic": "Ingeniería de software",
    "question": "¿Qué casos conviene cubrir en una prueba de validación?",
    "answer": "Un caso válido, valores límite y entradas incorrectas. También hay que comprobar que un fallo no deja los datos en un estado parcial o inconsistente."
  }
];

export const diagrams = [{
    "id": "study-map",
    "title": "De un tema a una idea clara",
    "subtitle": "Un recorrido de estudio",
    "width": 1060,
    "height": 600,
    "nodes": [{
        "id": "read",
        "x": 35,
        "y": 90,
        "w": 240,
        "h": 140,
        "title": "Explora",
        "subtitle": "Identifica las ideas principales",
        "detail": "Lee el tema con una pregunta en mente. Separa conceptos, ejemplos y dudas.",
        "icon": "eye",
        "color": "blue"
      },
      {
        "id": "connect",
        "x": 410,
        "y": 90,
        "w": 240,
        "h": 140,
        "title": "Conecta",
        "subtitle": "Haz visible la estructura",
        "detail": "Organiza las ideas en un mapa y escribe qué relación tiene cada una con las demás.",
        "icon": "nodes",
        "color": "mint"
      },
      {
        "id": "recall",
        "x": 785,
        "y": 90,
        "w": 240,
        "h": 140,
        "title": "Recuerda",
        "subtitle": "Inténtalo sin mirar",
        "detail": "Convierte las ideas en preguntas. Responde antes de revelar la explicación.",
        "icon": "cards",
        "color": "peach"
      },
      {
        "id": "explain",
        "x": 220,
        "y": 365,
        "w": 250,
        "h": 140,
        "title": "Explícalo",
        "subtitle": "Usa tus propias palabras",
        "detail": "Busca un ejemplo concreto y explica el concepto como si se lo contaras a otra persona.",
        "icon": "spark",
        "color": "lavender"
      },
      {
        "id": "revisit",
        "x": 600,
        "y": 365,
        "w": 250,
        "h": 140,
        "title": "Vuelve",
        "subtitle": "Da otra oportunidad a tus dudas",
        "detail": "Conserva las preguntas pendientes y vuelve a ellas en otra sesión de estudio.",
        "icon": "leaf",
        "color": "mint"
      }
    ],
    "edges": [
      [
        "read",
        "connect"
      ],
      [
        "connect",
        "recall"
      ],
      [
        "recall",
        "explain"
      ],
      [
        "explain",
        "revisit"
      ]
    ]
  },
  {
    "id": "learning",
    "title": "Cómo aprende un modelo",
    "subtitle": "De los ejemplos a una predicción",
    "width": 1050,
    "height": 580,
    "nodes": [{
        "id": "data",
        "x": 20,
        "y": 80,
        "w": 250,
        "h": 140,
        "title": "Recoger ejemplos",
        "subtitle": "Varias manos, varias sesiones",
        "icon": "camera",
        "color": "blue",
        "detail": "Cada ejemplo tiene 63 características y una etiqueta. Variar luz, distancia y orientación ayuda a generalizar."
      },
      {
        "id": "scale",
        "x": 400,
        "y": 80,
        "w": 250,
        "h": 140,
        "title": "Normalizar",
        "subtitle": "La muñeca como origen",
        "icon": "focus",
        "color": "mint",
        "detail": "Restamos la posición de la muñeca y dividimos por el tamaño de la mano. Se reducen los efectos de posición y escala."
      },
      {
        "id": "split",
        "x": 780,
        "y": 80,
        "w": 250,
        "h": 140,
        "title": "Separar sesiones",
        "subtitle": "Entrenamiento y evaluación",
        "icon": "nodes",
        "color": "peach",
        "detail": "Reservamos sesiones completas para comprobar el modelo con datos que no ha visto."
      },
      {
        "id": "train",
        "x": 780,
        "y": 360,
        "w": 250,
        "h": 140,
        "title": "Entrenar",
        "subtitle": "Aprender los parámetros",
        "icon": "lab",
        "color": "peach",
        "detail": "Una regresión logística aprende pesos que relacionan las características con las clases de gesto."
      },
      {
        "id": "evaluate",
        "x": 400,
        "y": 360,
        "w": 250,
        "h": 140,
        "title": "Evaluar",
        "subtitle": "Entender los errores",
        "icon": "eye",
        "color": "mint",
        "detail": "La matriz de confusión muestra qué gestos confunde el modelo. Un test independiente estima su generalización."
      },
      {
        "id": "predict",
        "x": 20,
        "y": 360,
        "w": 250,
        "h": 140,
        "title": "Reconocer",
        "subtitle": "Un gesto, una probabilidad",
        "icon": "hand",
        "color": "blue",
        "detail": "La inferencia calcula probabilidades. Un umbral y estabilidad temporal evitan activar acciones por detecciones aisladas."
      }
    ],
    "edges": [
      [
        "data",
        "scale"
      ],
      [
        "scale",
        "split"
      ],
      [
        "split",
        "train"
      ],
      [
        "train",
        "evaluate"
      ],
      [
        "evaluate",
        "predict"
      ]
    ]
  }
];

export const MAX_CARDS = 500;

export function validateCards(value, {
  min = 1
} = {}) {
  const text = (item, key, max) => typeof item[key] === 'string' && item[key].trim().length > 0 && item[key].length <= max;
  return Array.isArray(value) && value.length >= min && value.length <= MAX_CARDS &&
    new Set(value.map(item => item?.id)).size === value.length &&
    value.every(item => item && text(item, 'id', 4000) && text(item, 'topic', 4000) && text(item, 'question', 4000) &&
      text(item, 'answer', 4000) && (item.code === undefined || typeof item.code === 'string' && item.code.length <= 4000));
}
