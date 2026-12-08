// Трейлеры (YouTube, проверены) и демо-видео для демо-фильмов.
// Полные фильмы выкладывать нельзя (авторские права), поэтому video_url — открытые
// мультфильмы Blender Foundation (лицензия Creative Commons) как заглушка для плеера.

const TRAILERS = {
  'interstellar': 'zSWdZVtXT7E',
  'inception': 'YoHD9XEInc0',
  'the-dark-knight': 'EXeTwQWrcwY',
  'the-matrix': 'm8e-FF8MsqU',
  'the-shawshank-redemption': 'PLl99DlL6b4',
  'forrest-gump': 'bLvqoHBptjg',
  'the-green-mile': 'Ki4haFrqSrw',
  'the-lion-king': '4sj1MT05lAA',
  'spirited-away': 'ByXuk9QqQkk',
  'titanic': '2e-eXJ6HgkQ',
  'avatar': '5PSNL1qE6VY',
  'gladiator': 'P5ieIbInFpg',
  'pulp-fiction': 's7EdQ4FqbhY',
  'fight-club': 'BdJKm16Co6M',
  'the-fellowship-of-the-ring': 'V75dMMIW2B4',
  'back-to-the-future': 'qvsgGtivCgs',
  'terminator-2': 'CRRlbK5w8AE',
  'parasite': '5xH0HfJHsaY',
  'intouchables': '34WIbmXkewU',
  'some-like-it-hot': 'O3g-6_PIuyE',
  'alien': 'LjLamj-b0I8',
  'the-shining': 'S014oGZiSdI',
  'la-la-land': '0pdqf4P9MB8',
  'coco': 'Rvr68u6k5sI',
  'wall-e': 'CZ1CATNbXg0',
  'dune': 'n9xhJrPXop4',
  'oppenheimer': 'uYPbbksJxIg',
  'jurassic-park': 'lc0UehYemQA',
  'pirates-of-the-caribbean': 'naQr0uTrH_s',
  'march-of-the-penguins': 'pyYZCjVEsD8',
};

const DEMO_VIDEOS = [
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
  'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4',
];

// шаблоны демо-отзывов по оценке
const REVIEW_TEMPLATES = {
  high: [
    'Пересматривал уже несколько раз — каждый раз замечаю новые детали. Очень сильное кино.',
    'Отличная режиссура и актёрская игра. Рекомендую всем, кто ещё не видел.',
    'Один из моих любимых фильмов. Музыка и атмосфера — на высоте.',
    'Смотрел с друзьями, обсуждали потом весь вечер. Сильная история.',
    'Классика, которая совсем не устарела. Десять из десяти не жалко.',
  ],
  mid: [
    'Хороший фильм, но местами затянут. Финал понравился.',
    'Неплохо, но ожидал большего после всех отзывов. Один раз посмотреть стоит.',
    'Красиво снято, а вот сюжет показался немного предсказуемым.',
    'Актёры играют отлично, но середина фильма проседает.',
  ],
  low: [
    'Не моё. Слишком долго и скучновато, досмотрел с трудом.',
    'Ожидания не оправдались, хотя визуально всё сделано хорошо.',
  ],
};

module.exports = { TRAILERS, DEMO_VIDEOS, REVIEW_TEMPLATES };
