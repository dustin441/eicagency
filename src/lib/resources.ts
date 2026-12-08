import resources from '@/content/resources.json';
import { hiringVsWhiteLabelResource } from '@/content/hiring-vs-white-label-paid-media';
import { resourceClusters, resourceSeoOverrides, type ResourceCluster } from '@/content/resource-seo';

export type ResourcePost = {
  title: string;
  seoTitle?: string;
  slug: string;
  description: string;
  publishedAt: string;
  updatedAt: string;
  imageUrl: string;
  imageAltText: string;
  categories: unknown[];
  bodyHTML: string;
  originalUrl: string;
  youtubeId?: string;
  primaryQuery?: string;
  cluster?: ResourceCluster;
  relatedSlugs?: string[];
};

export function normalizeResourceBodyHTML(value: string) {
  return value
    .replace(/<h1(\s[^>]*)?>/gi, '<h2$1>')
    .replace(/<\/h1>/gi, '</h2>');
}

function applyResourceBodyReplacements(
  value: string,
  replacements: Array<{ search: string; replace: string }> = [],
) {
  return replacements.reduce((html, replacement) => html.replace(replacement.search, replacement.replace), value);
}

const aiVsHumansPaidAdsResource: ResourcePost = {
  title: 'AI vs. Humans in Paid Media: Why the Best Ad Strategy Is a Hybrid',
  seoTitle: 'AI vs. Humans in Paid Media: Why a Hybrid Strategy Wins',
  slug: 'ai-vs-humans-paid-ads',
  description:
    'AI can speed up paid ads reporting, but human judgment drives ROI. Learn what to automate, where AI falls short, and how to build a hybrid paid media strategy.',
  publishedAt: '2026-12-08T12:00:00.000Z',
  updatedAt: '2026-12-08T12:00:00.000Z',
  imageUrl: '/resources/assets/ai-vs-humans-paid-ads.svg',
  imageAltText: 'AI vs. Humans: finding the right balance in paid media strategy',
  categories: [],
  bodyHTML: `<div class="blog-html" id="blogPostContent">
<p><strong>How do you use AI for paid ads reporting and automation without losing the human judgment that drives real ROI?</strong></p>
<p>AI has been the dominant topic in marketing for the past couple of years, and paid advertising is no exception. AI can now pull together data from multiple ad platforms, surface insights in seconds, and recommend optimizations that used to take an analyst hours to find.</p>
<p>That raises an obvious question for agency owners and marketing leaders: if AI can do all that, where do humans fit in?</p>
<p>On a recent episode of the EIC Podcast, Mike Patterson and Dustin, EIC's strategy lead, dug into that question. Their answer is clear. AI is very useful in paid media, but only when it works alongside experienced people who understand strategy, business context, and accountability. EIC calls this a hybrid approach. Mike half-jokingly calls it a “cyborg” model.</p>
<p>Here's what that looks like in practice.</p>
<h2>Automation vs. AI: Understanding the Difference</h2>
<p>One of the biggest sources of confusion in paid media right now is the difference between automation and AI interpretation. They're often used interchangeably, but they do very different jobs.</p>
<p>Automation is about assembling data. It's the plumbing that moves information from many sources into one place, consistently and reliably. At EIC, automation handles tasks like:</p>
<ul>
<li>Pulling performance data from multiple ad platforms</li>
<li>Normalizing campaign names, date ranges, and metrics so different naming conventions mean the same thing in reporting</li>
<li>Updating pacing against the account's North Star metric and tracking how it's trending</li>
<li>Flagging unusual performance swings, up or down, so the team can scale spend when results are strong and pull back when they're not</li>
<li>Running a first-pass account audit across devices, locations, demographics, and creative to surface opportunities for review</li>
</ul>
<p>All of that data flows into a centralized data warehouse. That step matters because AI is only as good as the context it has. As Dustin puts it, automating the data into one place is what gives AI the context it needs to make better decisions.</p>
<h2>Automate the Assembly Line, Not the Accountability</h2>
<p>Mike summed up the philosophy this way: automate the assembly line, not the accountability.</p>
<p>Automation and AI can assemble the product. They can gather the data, organize it, and produce a first draft of insights. But the oversight, the final output, and responsibility for the results still belong to a human.</p>
<p>This distinction protects your budget. An AI-generated recommendation can sound confident and data-backed while missing the bigger picture completely.</p>
<h2>What AI Can't See: The Business Context Behind the Numbers</h2>
<p>The key word in this conversation is context. Metrics tell you what happened. They rarely tell you why, or whether it actually matters to the business.</p>
<p>Here are some of the questions a human strategist brings to the table that AI usually can't answer on its own:</p>
<ul>
<li><strong>Did lead quality improve?</strong> More leads mean nothing if they aren't the right leads.</li>
<li><strong>Is the sales team closing more deals?</strong> Ad performance and revenue performance aren't the same thing.</li>
<li><strong>Is speed-to-lead happening?</strong> Good leads that go cold because of slow follow-up can make a campaign look like it's failing.</li>
<li><strong>Did tracking break somewhere?</strong> A missing layer in end-to-end tracking can distort every metric downstream.</li>
<li><strong>Did the budget shift?</strong> Monthly budgets get split across campaigns, and changes in company priorities ripple through performance.</li>
<li><strong>What's the right comparison?</strong> Month-over-month numbers can mislead if you ignore seasonality.</li>
<li><strong>Is the campaign actually profitable?</strong> Are leads coming in, are they qualified, is the team closing deals, and are they entering deal values so ROI can be measured?</li>
</ul>
<p>If ROI can't be measured, a human needs to figure out which piece is broken. People also know where they have real data and where they're relying on correlation.</p>
<p>As Dustin notes, the same metric can mean very different things depending on the business's priorities. Translating numbers into meaning is still a human job.</p>
<h2>AI Surfaces Opportunities. Humans Decide Which Ones Matter.</h2>
<p>AI is excellent at generating ideas. Ask it to analyze an ad account and it will produce a long list of possible optimizations.</p>
<p>The hard part is knowing which opportunity will actually move the needle.</p>
<p>With limited context, AI will often recommend pushing budget toward platforms, campaigns, or audiences that an experienced strategist knows won't perform. It might suggest a shiny new tactic that looks promising on paper but has failed in the past for reasons the data doesn't show.</p>
<p>Dustin is optimistic that AI will get better at this over the next several years. For now, the best workflow is to let AI surface all the opportunities and have a human apply experience and context to choose the right direction.</p>
<p>Approval is also part of the process. Recommendations, with or without full context, still need to be reviewed, sorted, and approved before anything changes in a live account.</p>
<h2>The Financial Risks of Following AI Recommendations Blindly</h2>
<p>This isn't theoretical. EIC has seen the following AI recommendations come up repeatedly, and each one can cost real money if nobody checks it:</p>
<h3>Pausing Profitable Campaigns Because of Data Lag</h3>
<p>Conversion data doesn't always arrive in real time. AI may flag a campaign as underperforming and recommend pausing it when the results simply haven't been reported yet.</p>
<h3>Shifting Budget Toward Cheaper, Lower-Quality Leads</h3>
<p>A campaign with the lowest cost per lead (CPL) looks like a winner on a dashboard. But if those leads never convert, scaling that campaign means scaling waste. Conversations with the sales team give humans the lead-quality signal that AI doesn't have.</p>
<h3>Replacing Strong Creative Too Early</h3>
<p>AI may recommend swapping out creative before it has run long enough to reach statistical significance. That can kill ads that would have become top performers.</p>
<h3>Comparing Conversions That Aren't Apples to Apples</h3>
<p>Every ad platform defines a “conversion” a little differently. AI often treats them as the same, which leads to bad decisions about where to put budget.</p>
<h3>Making Too Many Changes at Once</h3>
<p>This is a classic mistake among inexperienced ad managers, and AI makes it easier. AI might recommend 40 changes, and making all of them at once means you can't tell which one caused the result, good or bad. When results swing and nobody can explain why, client trust erodes fast.</p>
<h2>Questions to Test Whether Your Team Is Using AI Well</h2>
<p>Whether you're evaluating your in-house team, an agency partner, or your own processes, these questions show whether AI is being used responsibly in your paid media program:</p>
<ul>
<li>Does the strategist understand the client's offer and sales process?</li>
<li>Can the team explain what changed and why?</li>
<li>Do they separate facts from hypotheses?</li>
<li>Are recommendations tied to evidence, or are they generic best practices?</li>
<li>Are changes reviewed and approved before they go live?</li>
</ul>
<p>If the answer to any of these is “no,” AI may be running your account instead of helping your team run it.</p>
<h2>The Bottom Line: AI Helps Experienced People Work Faster</h2>
<p>Dustin closed the conversation with the episode's main point:</p>
<blockquote><p>The best use of AI in paid media reporting is to help experienced people see the account faster, not to remove the experienced people.</p></blockquote>
<p>The goal isn't to replace strategists with algorithms. The goal is to make better decisions faster. Automation builds the data foundation, AI speeds up analysis and surfaces opportunities, and experienced people provide the context, judgment, and accountability that turn data into profitable results.</p>
<h2>Watch the Full Episode and Keep Learning</h2>
<p>This post covers the highlights, but the full conversation goes further into how EIC balances AI, automation, and human strategy in day-to-day paid media management.</p>
<ul>
<li><a href="https://youtu.be/-_gioKvvebo" target="_blank" rel="noopener noreferrer">Watch the full episode of the EIC Podcast on YouTube</a></li>
<li><a href="/resources">Read more paid media insights on the EIC resources page</a></li>
</ul>
<p>If you're an agency owner thinking about how AI is changing paid media for your clients, <a href="/eic-schedule-demo">book a discovery call with the EIC team</a> and let's talk about building a hybrid <a href="/white-label-ppc-management">paid media strategy</a> that works.</p>
<h2>Listen to the Episode on Spotify</h2>
<div style="border-radius: 12px; overflow: hidden; margin: 1.5rem 0;"><iframe style="border-radius: 12px;" src="https://open.spotify.com/embed/episode/0PcoEV3YPOj0pPYW1iJMnt?utm_source=generator" width="100%" height="152" frameborder="0" allowfullscreen="" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" title="Listen to AI vs. Humans in Paid Media on Spotify"></iframe></div>
<p><a href="https://open.spotify.com/episode/0PcoEV3YPOj0pPYW1iJMnt?si=rjl1xWG9TEC7lWB4Rf-RXg" target="_blank" rel="noopener noreferrer">Open this episode in Spotify</a></p>
</div>`,
  originalUrl: 'https://eic.agency/resources/ai-vs-humans-paid-ads',
  youtubeId: '-_gioKvvebo',
  primaryQuery: 'AI in paid media',
  cluster: 'ai-automation-and-agency-operations',
  relatedSlugs: [
    'building-the-best-marketing-dashboard',
    'b2b-advertising-metrics-that-matter',
    'b2b-lead-gen-google-ai-overviews',
  ],
};

export const resourcePosts: ResourcePost[] = ([
  aiVsHumansPaidAdsResource,
  hiringVsWhiteLabelResource,
  ...(resources as ResourcePost[]),
] as ResourcePost[]).map((post) => {
  const override = resourceSeoOverrides[post.slug] ?? {};
  return {
    ...post,
    ...override,
    bodyHTML: applyResourceBodyReplacements(
      normalizeResourceBodyHTML(override.bodyHTML ?? post.bodyHTML),
      override.bodyReplacements,
    ),
  };
});

export function getResourcePost(slug: string) {
  return resourcePosts.find((post) => post.slug === slug);
}

export function getFeaturedResources(limit = 3) {
  return resourcePosts.slice(0, limit);
}

export function getRelatedResources(slug: string, limit = 2) {
  const currentPost = getResourcePost(slug);
  if (!currentPost) return resourcePosts.slice(0, limit);

  const explicitRelated = (currentPost.relatedSlugs ?? [])
    .map(getResourcePost)
    .filter((post): post is ResourcePost => Boolean(post));
  if (explicitRelated.length >= limit) return explicitRelated.slice(0, limit);

  const clusterEntry = Object.entries(resourceClusters).find(([, slugs]) =>
    (slugs as readonly string[]).includes(slug),
  );
  const clusterRelated = clusterEntry
    ? (clusterEntry[1] as readonly string[])
        .filter((relatedSlug) => relatedSlug !== slug && !explicitRelated.some((post) => post.slug === relatedSlug))
        .map(getResourcePost)
        .filter((post): post is ResourcePost => Boolean(post))
    : [];
  const related = [...explicitRelated, ...clusterRelated];
  if (related.length >= limit) return related.slice(0, limit);

  const fallback = resourcePosts.filter(
    (post) => post.slug !== slug && !related.some((relatedPost) => relatedPost.slug === post.slug),
  );
  return [...related, ...fallback].slice(0, limit);
}

export function getResourceVideoId(post: ResourcePost) {
  if (post.youtubeId) return post.youtubeId;

  const match = post.bodyHTML.match(/(?:youtube\.com\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
  return match?.[1];
}

export function formatResourceDate(value: string) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}
