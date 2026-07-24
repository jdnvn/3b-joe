const BASE = "https://api.original.3b.dev";

async function fetchJSON(path: string) {
  const res = await fetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status} ${res.statusText}`);
  return res.json();
}

async function main() {
  // Fetch spaces and workflows in parallel
  const [spaces, workflows] = await Promise.all([
    fetchJSON("/api/v1/spaces"),
    fetchJSON("/api/v1/workflows"),
  ]);

  // For each workflow, fetch recent runs and executions (limited)
  const workflowDetails = await Promise.all(
    workflows.map(async (wf: any) => {
      const [detail, runs, executions] = await Promise.all([
        fetchJSON(`/api/v1/workflows/${wf.id}`),
        fetchJSON(`/api/v1/workflows/${wf.id}/runs?limit=10`),
        fetchJSON(`/api/v1/workflows/${wf.id}/executions?limit=20`),
      ]);
      return {
        ...wf,
        steps: detail.steps,
        links: detail.links,
        branches: detail.branches,
        runs,
        executions,
      };
    })
  );

  const output = {
    fetched_at: new Date().toISOString(),
    spaces,
    workflows: workflowDetails,
  };

  console.log(JSON.stringify(output));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
