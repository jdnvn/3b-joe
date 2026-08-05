// Read the HTTP request from stdin
const input = await Bun.stdin.text();

// Parse URL from the POST body (JSON)
const bodyStart = input.indexOf("\r\n\r\n");
const body = bodyStart >= 0 ? input.slice(bodyStart + 4) : input;
const { url } = JSON.parse(body);

if (!url) {
  console.error("No URL provided");
  process.exit(1);
}

// Normalize URL - ensure it has a protocol
const normalizedUrl = url.startsWith("http") ? url : `https://${url}`;
console.error(`Analyzing URL: ${normalizedUrl}`);

// ---- URLScan.io ----
async function scanWithURLScan(targetUrl: string) {
  console.error("Submitting to URLScan.io...");
  
  const submitRes = await fetch("https://urlscan.io/api/v1/scan/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url: targetUrl,
      visibility: "unlisted",
    }),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text();
    console.error(`URLScan submit error: ${submitRes.status} - ${errText}`);
    return { error: `Submission failed: ${submitRes.status}`, status: "error" };
  }

  const submitData = await submitRes.json();
  const uuid = submitData.uuid;
  const resultUrl = `https://urlscan.io/result/${uuid}/`;
  console.error(`URLScan scan submitted, UUID: ${uuid}`);

  // Poll for results - wait initial 15 seconds, then poll every 5s
  await new Promise((r) => setTimeout(r, 15000));

  for (let i = 0; i < 12; i++) {
    console.error(`URLScan polling attempt ${i + 1}/12...`);
    const resultRes = await fetch(`https://urlscan.io/api/v1/result/${uuid}/`);
    
    if (resultRes.ok) {
      const data = await resultRes.json();
      return {
        status: "complete",
        uuid,
        resultUrl,
        screenshotUrl: `https://urlscan.io/screenshots/${uuid}.png`,
        verdicts: data.verdicts || {},
        lists: data.lists || {},
        stats: data.stats || {},
        page: data.page || {},
        task: data.task || {},
      };
    }
    
    if (resultRes.status !== 404) {
      const errText = await resultRes.text();
      console.error(`URLScan result error: ${resultRes.status} - ${errText}`);
    }
    
    await new Promise((r) => setTimeout(r, 5000));
  }

  return {
    status: "pending",
    uuid,
    resultUrl,
    message: "Scan is still processing. Check the result URL manually.",
  };
}

// ---- VirusTotal ----
async function scanWithVirusTotal(targetUrl: string) {
  console.error("Submitting to VirusTotal...");

  const submitRes = await fetch("https://www.virustotal.com/api/v3/urls", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `url=${encodeURIComponent(targetUrl)}`,
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text();
    console.error(`VirusTotal submit error: ${submitRes.status} - ${errText}`);
    return { error: `Submission failed: ${submitRes.status}`, status: "error" };
  }

  const submitData = await submitRes.json();
  const analysisId = submitData.data?.id;
  console.error(`VirusTotal scan submitted, Analysis ID: ${analysisId}`);

  // Poll for results
  await new Promise((r) => setTimeout(r, 10000));

  for (let i = 0; i < 12; i++) {
    console.error(`VirusTotal polling attempt ${i + 1}/12...`);
    const resultRes = await fetch(
      `https://www.virustotal.com/api/v3/analyses/${analysisId}`
    );

    if (resultRes.ok) {
      const data = await resultRes.json();
      const status = data.data?.attributes?.status;

      if (status === "completed") {
        const attrs = data.data.attributes;
        // Also try to get the URL report for more details
        const urlId = Buffer.from(targetUrl, "utf-8")
          .toString("base64")
          .replace(/=+$/, "");
        
        let urlReport = null;
        try {
          const urlRes = await fetch(
            `https://www.virustotal.com/api/v3/urls/${urlId}`
          );
          if (urlRes.ok) {
            const urlData = await urlRes.json();
            urlReport = urlData.data?.attributes || null;
          }
        } catch (e) {
          console.error("Failed to fetch URL report:", e);
        }

        return {
          status: "complete",
          analysisId,
          stats: attrs.stats || {},
          results: attrs.results || {},
          urlReport,
          vtUrl: `https://www.virustotal.com/gui/url/${urlId}`,
        };
      }

      if (status === "queued" || status === "in-progress") {
        console.error(`VirusTotal status: ${status}`);
      }
    } else {
      const errText = await resultRes.text();
      console.error(`VirusTotal result error: ${resultRes.status} - ${errText}`);
    }

    await new Promise((r) => setTimeout(r, 5000));
  }

  return {
    status: "pending",
    analysisId,
    message: "Analysis is still processing.",
  };
}

// Run both scans in parallel
const [urlscanResult, vtResult] = await Promise.all([
  scanWithURLScan(normalizedUrl).catch((e) => ({
    status: "error" as const,
    error: e.message,
  })),
  scanWithVirusTotal(normalizedUrl).catch((e) => ({
    status: "error" as const,
    error: e.message,
  })),
]);

const result = {
  url: normalizedUrl,
  timestamp: new Date().toISOString(),
  urlscan: urlscanResult,
  virustotal: vtResult,
};

console.error("Analysis complete, outputting results");
console.log(JSON.stringify(result));
