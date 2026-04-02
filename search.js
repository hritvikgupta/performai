const resultRegex = /<a rel="nofollow" class="result__a" href="([^"]*)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;

async function web_search(query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const resp = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
    }
  });
  const html = await resp.text();
  const results = [];
  let match;
  while ((match = resultRegex.exec(html)) !== null && results.length < 5) {
    const title = match[2].replace(/<[^>]+>/g, "").trim();
    const snippet = match[3].replace(/<[^>]+>/g, "").trim();
    results.push({ title, snippet });
  }
  console.log(JSON.stringify(results, null, 2));
}

web_search("testing framework for different types of AI agents voice email scraping");
