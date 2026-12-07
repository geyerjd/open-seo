export type MonidRoute = {
  endpoint: string;
  pathParams?: Record<string, string>;
  queryParams?: Record<string, string>;
};

const ENDPOINTS: Record<string, string> = {
  "/v3/ai_optimization/llm_mentions/search/live": "/ai/mentions-search",
  "/v3/ai_optimization/llm_mentions/aggregated_metrics/live":
    "/ai/mentions-target-metrics",
  "/v3/ai_optimization/llm_mentions/cross_aggregated_metrics/live":
    "/ai/mentions-multi-target-metrics",
  "/v3/ai_optimization/llm_mentions/top_pages/live": "/ai/mentions-top-pages",
  "/v3/ai_optimization/chat_gpt/llm_scraper/live/advanced":
    "/ai/chatgpt-search",
  "/v3/ai_optimization/gemini/llm_scraper/live/advanced": "/ai/gemini-search",
  "/v3/backlinks/backlinks/live": "/backlinks/backlinks",
  "/v3/backlinks/domain_pages_summary/live": "/backlinks/domain-pages-summary",
  "/v3/backlinks/history/live": "/backlinks/history",
  "/v3/backlinks/referring_domains/live": "/backlinks/referring-domains",
  "/v3/backlinks/summary/live": "/backlinks/summary",
  "/v3/business_data/business_listings/categories": "/business/categories",
  "/v3/business_data/business_listings/search/live": "/business/listings",
  "/v3/business_data/google/extended_reviews/task_post":
    "/google-business/extended-reviews",
  "/v3/business_data/google/my_business_info/live": "/google-business/info",
  "/v3/business_data/google/my_business_updates/task_post":
    "/google-business/updates",
  "/v3/business_data/google/questions_and_answers/live":
    "/google-business/questions",
  "/v3/business_data/google/reviews/task_post": "/google-business/reviews",
  "/v3/dataforseo_labs/google/domain_rank_overview/live":
    "/labs/domain-rank-overview",
  "/v3/dataforseo_labs/google/keyword_ideas/live": "/labs/keyword-ideas",
  "/v3/dataforseo_labs/google/keyword_overview/live": "/labs/keyword-overview",
  "/v3/dataforseo_labs/google/keyword_suggestions/live":
    "/labs/keyword-suggestions",
  "/v3/dataforseo_labs/google/ranked_keywords/live": "/labs/ranked-keywords",
  "/v3/dataforseo_labs/google/related_keywords/live": "/labs/related-keywords",
  "/v3/dataforseo_labs/google/relevant_pages/live": "/labs/relevant-pages",
  "/v3/dataforseo_labs/google/serp_competitors/live": "/labs/serp-competitors",
  "/v3/keywords_data/google_ads/keywords_for_keywords/live":
    "/keywords/google-ads-keywords-for-keywords",
  "/v3/keywords_data/google_ads/search_volume/live":
    "/keywords/google-ads-search-volume",
  "/v3/on_page/lighthouse/live/json": "/onpage/lighthouse",
  "/v3/serp/google/local_finder/live/advanced": "/serp/google-local-finder",
  "/v3/serp/google/maps/live/advanced": "/serp/google-maps",
  "/v3/serp/google/maps/task_post": "/serp/google-maps",
  "/v3/serp/google/ai_mode/live/advanced": "/serp/google-ai-mode",
  "/v3/serp/google/ai_mode/task_post": "/serp/google-ai-mode",
  "/v3/serp/google/organic/live/advanced": "/serp/google-organic",
  "/v3/serp/google/organic/task_post": "/serp/google-organic",
};

type RouteResolver = (pathname: string) => MonidRoute | null;

function locationRoute(pathname: string): MonidRoute | null {
  const location = pathname.match(/^\/v3\/serp\/google\/locations\/([^/]+)$/);
  return location?.[1]
    ? {
        endpoint: "/serp/google-locations",
        queryParams: { country: decodeURIComponent(location[1]) },
      }
    : null;
}

function modelCatalogRoute(pathname: string): MonidRoute | null {
  const modelCatalog = pathname.match(
    /^\/v3\/ai_optimization\/(chat_gpt|gemini|perplexity)\/llm_responses\/models$/,
  );
  if (!modelCatalog?.[1]) return null;
  const model = modelCatalog[1] === "chat_gpt" ? "chatgpt" : modelCatalog[1];
  return { endpoint: `/ai/${model}-models` };
}

function modelResponseRoute(pathname: string): MonidRoute | null {
  const modelResponse = pathname.match(
    /^\/v3\/ai_optimization\/(chat_gpt|gemini|perplexity)\/llm_responses\/live$/,
  );
  if (!modelResponse?.[1]) return null;
  const model = modelResponse[1] === "chat_gpt" ? "chatgpt" : modelResponse[1];
  return { endpoint: `/ai/${model}-response` };
}

function aiTrackingRoute(pathname: string): MonidRoute | null {
  const aiTracking = pathname.match(
    /^\/v3\/ai_optimization\/(chat_gpt|gemini)\/llm_scraper\/task_post$/,
  );
  if (!aiTracking?.[1]) return null;
  const model = aiTracking[1] === "chat_gpt" ? "chatgpt" : "gemini";
  return { endpoint: `/ai/${model}-search` };
}

const DYNAMIC_ROUTES: RouteResolver[] = [
  locationRoute,
  modelCatalogRoute,
  modelResponseRoute,
  aiTrackingRoute,
];

export function resolveMonidRoute(pathname: string): MonidRoute | null {
  const exact = ENDPOINTS[pathname];
  if (exact) return { endpoint: exact };
  for (const resolve of DYNAMIC_ROUTES) {
    const route = resolve(pathname);
    if (route) return route;
  }
  return null;
}

export function taskGetRunId(pathname: string): string | null {
  const match = pathname.match(/\/task_get\/(?:advanced\/)?([^/]+)$/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}
