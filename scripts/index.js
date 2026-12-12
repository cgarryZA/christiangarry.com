import { loadPublicCv, entryHref, safeCoverUrl } from "./cv-data.js?v=20261022b";

const GITHUB_USERNAME = "cgarryZA";
const EXCLUDED_REPOS = new Set(["cv", "cgarryza", "christiangarry.com", "keyboard"]);
// Read and citation counts for paper cards, published by my own server.
const PAPER_STATS_URL = "https://public.christiangarry.com/public/papers";
const ARXIV_ABS = /^https:\/\/arxiv\.org\/abs\/(\d{4}\.\d{4,5})/;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function publicLink(label, href, className) {
  const url = new URL(href);
  if (url.protocol !== "https:") throw new Error("Expected a public HTTPS link");
  const link = element("a", className, label);
  link.href = url.href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

async function loadFeaturedProjects() {
  const response = await fetch("data/pinned_projects.json");
  if (!response.ok) throw new Error("Project details unavailable");
  const projects = await response.json();
  const cards = projects.map((project) => {
    const card = element("article", "featured-card");
    card.setAttribute("role", "listitem");
    const arxiv = ARXIV_ABS.exec(project.links[0].url);
    if (arxiv) card.dataset.arxiv = arxiv[1];
    const inner = element("div", "featured-inner");
    inner.append(element("p", "featured-meta", project.category));
    const title = element("h3", "featured-title");
    title.append(publicLink(project.title, project.links[0].url));
    inner.append(title, element("p", "featured-subtitle", project.subtitle));
    inner.append(element("p", "featured-body", project.description));
    const tags = element("ul", "project-tags");
    project.tags.forEach((tag) => tags.append(element("li", "", tag)));
    inner.append(tags);
    const actions = element("div", "project-actions");
    project.links.forEach((link) => actions.append(publicLink(link.label + " ↗", link.url, "text-link")));
    inner.append(actions);
    card.append(inner);
    return card;
  });
  document.getElementById("featured-projects").replaceChildren(...cards);
}

function plural(n, word) {
  return n.toLocaleString("en-GB") + " " + word + (n === 1 ? "" : "s");
}

// Adds "262 reads in the last 90 days \u00b7 3 citations" under a paper card's
// subtitle. Optional: if the server is unreachable the cards stay as they are.
async function addPaperStats() {
  const cards = document.querySelectorAll("#featured-projects [data-arxiv]");
  if (!cards.length) return;
  const response = await fetch(PAPER_STATS_URL, { signal: AbortSignal.timeout(6000) });
  if (!response.ok) return;
  const data = await response.json();
  const byId = new Map((data.papers || []).map((paper) => [paper.arxiv_id, paper]));
  cards.forEach((card) => {
    const paper = byId.get(card.dataset.arxiv);
    if (!paper) return;
    const parts = [];
    if (Number.isFinite(paper.reads_90d)) parts.push(plural(paper.reads_90d, "read") + " in the last " + (data.reads_window_days || 90) + " days");
    if (Number.isFinite(paper.citations)) parts.push(plural(paper.citations, "citation"));
    if (!parts.length) return;
    const line = element("p", "paper-stats", parts.join(" \u00b7 "));
    const asOf = paper.reads_as_of ? new Date(paper.reads_as_of) : null;
    line.title = "Reads: SciX/ADS rolling 90-day count" +
      (asOf && !Number.isNaN(asOf.valueOf()) ? ", updated " + asOf.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "") +
      ". Citations: distinct citing papers.";
    card.querySelector(".featured-subtitle")?.after(line);
  });
}

async function loadRecentCode() {
  const response = await fetch("https://api.github.com/users/" + GITHUB_USERNAME + "/repos?per_page=100&sort=pushed");
  if (!response.ok) throw new Error("GitHub repositories unavailable");
  const repos = (await response.json())
    .filter((repo) => !repo.fork && !repo.archived && !repo.private && repo.description && !EXCLUDED_REPOS.has(repo.name.toLowerCase()))
    .sort((a, b) => new Date(b.pushed_at) - new Date(a.pushed_at))
    .slice(0, 3);
  if (!repos.length) return;
  const cards = repos.map((repo) => {
    const card = element("div", "repo-item");
    card.setAttribute("role", "listitem");
    const link = publicLink("", repo.html_url, "latest-card");
    link.append(element("h3", "repo-name", repo.name));
    link.append(element("p", "desc", repo.description));
    const details = element("p", "badges");
    if (repo.language) details.append(element("span", "", repo.language));
    const date = new Date(repo.pushed_at);
    if (!Number.isNaN(date.valueOf())) {
      const time = element("time", "", "Updated " + date.toLocaleDateString("en-GB", { month: "short", year: "numeric" }));
      time.dateTime = date.toISOString();
      details.append(time);
    }
    link.append(details);
    card.append(link);
    return card;
  });
  document.getElementById("repo-list").replaceChildren(...cards);
}

async function loadCurrentWork() {
  const cv = await loadPublicCv();
  const entry = cv.entries.find((item) => item.id === cv.highlight);
  if (!entry) return;
  document.getElementById("cv-latest-link").href = entryHref(entry);
  document.getElementById("cv-title").textContent = entry.title;
  document.getElementById("cv-date").textContent = entry.period || entry.date || "";
  document.getElementById("cv-snippet").textContent = entry.summary;
  const cover = safeCoverUrl(entry.cover);
  if (cover) {
    const image = document.getElementById("cv-cover");
    image.src = cover;
    image.hidden = false;
  }
}

document.getElementById("year").textContent = String(new Date().getFullYear());
// Each section has useful static links if a network request is unavailable.
const featured = loadFeaturedProjects();
await Promise.allSettled([featured, featured.then(addPaperStats), loadRecentCode(), loadCurrentWork()]);
