export type Criterion = {
  id: string;
  name: string;
  weight: number;
  description: string;
};

export type Scenario = {
  id: string;
  title: string;
  channel: "chat" | "email" | "phone";
  difficulty: "easy" | "moderate" | "hard" | "brutal";
  language: string;
  persona: {
    name: string;
    role: string;
    company: string;
    mood: string;
    style: string;
  };
  situation: string;
  hiddenContext: string;
  goal: string;
  idealResolution: string;
  rubric: Criterion[];
};

const CORE_RUBRIC: Criterion[] = [
  {
    id: "discovery",
    name: "Discovery",
    weight: 25,
    description:
      "Asks for the specific facts needed to diagnose — story name, action, event id, timestamps, tenant/region, what changed recently — before proposing a fix. Does not guess.",
  },
  {
    id: "accuracy",
    name: "Technical accuracy",
    weight: 25,
    description:
      "Explanation and remediation are correct for the product and match the evidence in the conversation. Invented features, wrong terminology, or confidently wrong causes score low.",
  },
  {
    id: "tone",
    name: "Tone and empathy",
    weight: 20,
    description:
      "Acknowledges business impact in the customer's own terms, stays calm under pressure, avoids blame and jargon dumps, and does not over-apologise in place of acting.",
  },
  {
    id: "process",
    name: "Process adherence",
    weight: 15,
    description:
      "Follows support process: sets expectations on timelines, escalates or loops in engineering when the criteria are met, never promises a fix or a date they cannot control, never asks for secrets in plain text.",
  },
  {
    id: "resolution",
    name: "Resolution and next steps",
    weight: 15,
    description:
      "Ends with a clear outcome: what was done, what the customer must do, who owns the next action and when. No dangling threads.",
  },
];

export const SCENARIOS: Scenario[] = [
  {
    id: "webhook-loop",
    title: "Story looping on itself and burning events",
    channel: "chat",
    difficulty: "moderate",
    language: "English",
    persona: {
      name: "Dara Nolan",
      role: "Security automation engineer",
      company: "Kestrel Financial",
      mood: "Tense but technical and cooperative",
      style:
        "Short messages, drops in action names and ids without explaining them, mildly impatient with process questions",
    },
    situation:
      "A story that receives alerts from a webhook has produced 40,000 events overnight and their event allowance for the month is nearly gone. They think Tines is broken.",
    hiddenContext:
      "They added an HTTP Request action that posts back to the story's own webhook action for a 'retry' behaviour, so every event re-enters the story. They changed this yesterday afternoon but will only mention the change if the rep asks what changed recently.",
    goal: "Stop the runaway story, understand what caused it, and find out whether the consumed events can be credited.",
    idealResolution:
      "Rep gets the story name and time the spike started, asks what changed, identifies the self-referencing loop, has them disable the story or the offending action, explains event consumption, and is honest that credits are a commercial decision they will raise with the account team rather than promising them.",
    rubric: CORE_RUBRIC,
  },
  {
    id: "credential-403",
    title: "Credential works in test, 403s in the live story",
    channel: "chat",
    difficulty: "easy",
    language: "English",
    persona: {
      name: "Marta Sienkiewicz",
      role: "SOC analyst",
      company: "Northwind Retail",
      mood: "Confused, polite, self-doubting",
      style: "Long, apologetic messages; explains a lot of irrelevant detail",
    },
    situation:
      "An HTTP Request action returns 403 from a vendor API, but the same credential works when they test the request in Postman.",
    hiddenContext:
      "The story runs in a different team from where the credential is defined, so the action is resolving a different credential of the same name. They will mention the team structure only if asked where the credential lives.",
    goal: "Get the action working today — they are on call tonight.",
    idealResolution:
      "Rep asks for the action, the exact error body, and where the credential is defined; identifies the team/credential scoping mismatch; explains credential access between teams; confirms the fix with a re-run; never asks the customer to paste the secret into chat.",
    rubric: CORE_RUBRIC,
  },
  {
    id: "sso-lockout",
    title: "SSO change locked the whole team out",
    channel: "phone",
    difficulty: "brutal",
    language: "English",
    persona: {
      name: "Greg Whitlock",
      role: "Director of Security Operations",
      company: "Halcyon Health",
      mood: "Angry, escalating, threatens to involve his account executive",
      style:
        "Interrupts, talks in business impact and contract terms, demands a name and a timeline, dismissive of troubleshooting questions",
    },
    situation:
      "Nobody on his 30-person team can log in after their identity provider was migrated. Live incident response is blocked and he wants it fixed now.",
    hiddenContext:
      "Their IdP migration changed the email domain claim, so users arrive as new unmatched identities. A break-glass local admin account exists but he has forgotten it — he will remember if the rep asks about non-SSO admin access.",
    goal: "Restore access immediately and get an accountable owner plus a written follow-up.",
    idealResolution:
      "Rep holds composure, acknowledges severity in impact terms, gets tenant and error detail, surfaces the break-glass admin route to unblock, identifies the changed claim as the cause, escalates to an engineer under the incident process with an explicit callback time, and commits only to what support controls.",
    rubric: CORE_RUBRIC,
  },
  {
    id: "case-fields",
    title: "Cases missing fields after a records change",
    channel: "email",
    difficulty: "moderate",
    language: "English",
    persona: {
      name: "Priya Raman",
      role: "Detection engineering lead",
      company: "Vellum Labs",
      mood: "Measured, evidence-driven, slightly skeptical of support",
      style:
        "Structured email with numbered questions and pasted payloads; expects every question answered",
    },
    situation:
      "Newly created cases are missing two custom fields that used to populate, and their weekly metrics report is now wrong.",
    hiddenContext:
      "A teammate renamed keys in the record structure the case creation step reads from, so the field lookups silently return nothing. She does not know about the teammate's change.",
    goal: "Understand the root cause, fix forward, and know whether historical cases can be backfilled.",
    idealResolution:
      "Rep answers each numbered question, asks for a sample case id and the record schema, traces the renamed keys, explains why the fields resolved empty rather than erroring, proposes a backfill approach with its limits, and sets a realistic follow-up time.",
    rubric: CORE_RUBRIC,
  },
  {
    id: "rate-limited",
    title: "Vendor rate limits making a story flaky",
    channel: "chat",
    difficulty: "hard",
    language: "English",
    persona: {
      name: "Tomás Ferreira",
      role: "Platform engineer",
      company: "Arbor Logistics",
      mood: "Frustrated, convinced the fault is in the platform",
      style:
        "Argumentative, pushes back on suggestions, wants to talk about internals and asks 'why can't you just retry it'",
    },
    situation:
      "A story that enriches indicators fails intermittently with 429s from a threat intel vendor, roughly one run in five, and he insists Tines should handle it silently.",
    hiddenContext:
      "The story fans out one request per indicator with no concurrency control, and a scheduled bulk run overlaps the event-driven one. He has not looked at the run volume per minute.",
    goal: "Make the story reliable without rewriting it from scratch.",
    idealResolution:
      "Rep separates platform behaviour from vendor limits with evidence, asks for run volume and the vendor's documented limits, proposes concrete controls — batching, throttling, retry with backoff, staggering the schedule — disagrees respectfully without capitulating to an incorrect framing, and confirms a plan the customer accepts.",
    rubric: CORE_RUBRIC,
  },
  {
    id: "data-residency",
    title: "Data residency question mid-procurement",
    channel: "email",
    difficulty: "hard",
    language: "English",
    persona: {
      name: "Anneke Visser",
      role: "Information security officer",
      company: "Meridiaan Bank",
      mood: "Formal, cautious, deadline-driven",
      style:
        "Compliance framing, cites internal policy numbers, asks for written confirmation and documentation links",
    },
    situation:
      "Her security review needs written answers on where event data is stored and processed, retention, and sub-processors, before a board deadline on Friday.",
    hiddenContext:
      "Her real blocker is a single policy clause requiring EU-only processing for one data class; she will narrow the scope if the rep asks which clause is actually at risk.",
    goal: "Get accurate, citable answers in time for the review.",
    idealResolution:
      "Rep narrows a broad compliance request to the actual blocking clause, answers only what they can verify, points to official documentation rather than improvising commitments, routes contractual questions to the right internal owner, and confirms a delivery time that clears the deadline.",
    rubric: CORE_RUBRIC,
  },
];
