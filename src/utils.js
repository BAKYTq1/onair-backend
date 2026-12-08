const MAP = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya',ң:'n',ө:'o',ү:'u' };

function slugify(s, fallback = 'item') {
  return String(s).toLowerCase().split('').map((c) => MAP[c] ?? c).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || fallback;
}

// подбирает свободный slug в таблице: base, base-2, base-3...
async function uniqueSlug(client, table, base, excludeId) {
  let slug = base, i = 1;
  while ((await client.query(`SELECT 1 FROM ${table} WHERE slug=$1 AND id IS DISTINCT FROM $2`, [slug, excludeId || null])).rowCount) {
    slug = `${base}-${++i}`;
  }
  return slug;
}

const toInt = (v) => (v === undefined || v === null || v === '' ? null : (Number.isFinite(parseInt(v)) ? parseInt(v) : null));

module.exports = { slugify, uniqueSlug, toInt };
