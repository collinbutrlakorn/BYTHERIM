// Prints the text Real App puts in a link's page description, ready to paste
// into the Box score template on the Graphics page:
//   node tools/realapp-line.mjs https://www.realapp.com/OoFEc8Fr86047
// The page only has the headline numbers, the opponent, the score and the date.
const url = process.argv[2];
if (!/^https:\/\/(www\.)?realapp\.com\//.test(url || '')) { console.error('Usage: node tools/realapp-line.mjs https://www.realapp.com/<id>'); process.exit(1); }
const html = await (await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' } })).text();
const un = s => s.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const m = /<meta[^>]+(?:property|name)=["'](?:og:)?description["'][^>]*content=["']([^"']+)["']/i.exec(html) || /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:)?description["']/i.exec(html);
if (!m) { console.error('No description found on that page.'); process.exit(1); }
console.log(un(m[1]));
