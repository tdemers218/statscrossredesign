const netflixChart = 'https://www.netflix.com/tudum/top10/data/all-weeks-global.tsv';
const appleChart = 'https://itunes.apple.com/us/rss/topmovies/limit=25/json';

async function readChart(url, format) {
  const response = await fetch(url, { signal: AbortSignal.timeout(2200) });
  if (!response.ok) throw new Error('Chart source unavailable.');
  return format === 'text' ? response.text() : response.json();
}

function netflixTitles(tsv) {
  const [header, ...lines] = tsv.trim().split(/\r?\n/);
  const fields = header.split('\t');
  const [week, category, rank, title] = ['week', 'category', 'weekly_rank', 'show_title'].map(field => fields.indexOf(field));
  if ([week, category, rank, title].includes(-1)) throw new Error('Unexpected Netflix chart format.');

  const rows = lines.map(line => line.split('\t'));
  const latest = rows.reduce((date, row) => row[week] > date ? row[week] : date, '');
  const seen = new Set();
  return rows
    .filter(row => row[week] === latest && row[title])
    .sort((a, b) => Number(a[rank]) - Number(b[rank]))
    .flatMap(row => {
      const kind = row[category].startsWith('TV') ? 'tv' : 'movies';
      const key = kind + ':' + row[title].toLowerCase();
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ kind, title: row[title] }];
    });
}

function appleTitles(data) {
  const entries = data.feed?.entry ?? [];
  return entries.flatMap(entry => {
    const title = entry['im:name']?.label;
    return title ? [{ title, kind: 'movies' }] : [];
  });
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ titles: [] });
  }
  const [netflix, apple] = await Promise.allSettled([
    readChart(netflixChart, 'text').then(netflixTitles),
    readChart(appleChart, 'json').then(appleTitles)
  ]);
  if (netflix.status === 'rejected' && apple.status === 'rejected') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ titles: [] });
  }

  const netflixRows = netflix.value ?? [];
  const series = netflixRows.filter(item => item.kind === 'tv').slice(0, 10);
  const netflixMovies = netflixRows.filter(item => item.kind === 'movies').slice(0, 10);
  const appleMovies = (apple.value ?? []).slice(0, 12);
  const titles = [];
  for (let index = 0; index < Math.max(series.length, netflixMovies.length, appleMovies.length); index++) {
    titles.push(...[series[index], netflixMovies[index], appleMovies[index]].filter(Boolean));
  }
  const complete = netflix.status === 'fulfilled' && apple.status === 'fulfilled';
  res.setHeader('Cache-Control', complete ? 'public, max-age=1800' : 'public, max-age=300');
  res.setHeader('Vercel-CDN-Cache-Control', complete
    ? 'public, s-maxage=21600, stale-while-revalidate=43200'
    : 'public, s-maxage=600');
  return res.status(200).json({ titles });
};
