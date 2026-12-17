import Link from 'next/link';
import { ArrowRight, BookOpenText, Download, Network, Search, Sparkles } from 'lucide-react';
import { formatResourceDate, getResourcePost, resourcePosts } from '@/lib/resources';
import MarketingHeader from '@/components/MarketingHeader';
import { resourceClusterDetails, resourceClusters, type ResourceCluster } from '@/content/resource-seo';
import { SITE_URL, breadcrumbSchema, serializeJsonLd } from '@/lib/seo';

const socialImage = '/og-eic-white-label-paid-media.png';

const latestDownload = {
  publishedAt: '2026-09-24',
  image: '/resources/assets/tool-manufacturer-case-study.jpg',
  title: 'Tool Manufacturer Case Study',
  copy: 'How a tool manufacturer doubled leads and cut cost per lead by 46% without increasing ad spend.',
  href: 'https://drive.google.com/file/d/1cTeCNYb5hueGAI5RKX1S_I9NywXiOBA5/view?usp=sharing',
};

export const metadata = {
  title: 'White Label Paid Media Resources',
  description:
    'White-label paid media resources, lead generation frameworks, and client analytics thinking for marketing agencies building a stronger performance offer.',
  alternates: {
    canonical: '/resources',
  },
  openGraph: {
    title: 'White Label Paid Media Resources | EIC Agency',
    description:
      'White-label paid media resources, lead generation frameworks, and client analytics thinking for marketing agencies building a stronger performance offer.',
    url: '/resources',
    images: [socialImage],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'White Label Paid Media Resources | EIC Agency',
    description:
      'White-label paid media resources, lead generation frameworks, and client analytics thinking for marketing agencies building a stronger performance offer.',
    images: [socialImage],
  },
};

export default function ResourcesPage() {
  const featured = resourcePosts.slice(0, 3);
  const rest = resourcePosts.slice(3);
  const clusterSections = (Object.keys(resourceClusters) as ResourceCluster[]).map((cluster) => ({
    cluster,
    ...resourceClusterDetails[cluster],
    posts: resourceClusters[cluster]
      .map((slug) => getResourcePost(slug))
      .filter((post): post is NonNullable<typeof post> => Boolean(post))
      .slice(0, 3),
  }));
  const collectionSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${SITE_URL}/resources#webpage`,
        url: `${SITE_URL}/resources`,
        name: 'White Label Paid Media Resources',
        description: metadata.description,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: resourcePosts.length,
          itemListElement: resourcePosts.map((post, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: post.title,
            url: `${SITE_URL}/resources/${post.slug}`,
          })),
        },
      },
      breadcrumbSchema([
        { name: 'Home', path: '/' },
        { name: 'Resources', path: '/resources' },
      ]),
    ],
  };

  return (
    <main className="min-h-screen bg-[#f7f4ef] text-slate-950">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionSchema) }} />
      <MarketingHeader />
      <section className="relative overflow-hidden px-5 py-20 sm:px-6 lg:px-8">
        <div className="absolute left-1/2 top-0 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-brand-orange/10 blur-3xl" />
        <div className="relative mx-auto max-w-7xl">
          <Link href="/" className="mb-10 inline-flex items-center gap-2 text-sm font-bold text-brand-forest">
            ← Back to home
          </Link>
          <div className="max-w-4xl">
            <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-brand-forest/10 bg-white/70 px-4 py-2 text-xs font-bold uppercase tracking-[0.22em] text-brand-forest shadow-sm">
              <BookOpenText className="h-4 w-4 text-brand-orange" />
              Resources
            </div>
            <h1 className="text-5xl font-semibold tracking-[-0.06em] text-brand-forest sm:text-6xl lg:text-7xl">
              Practical thinking for marketing agency growth and white-label performance advertising.
            </h1>
            <p className="mt-7 max-w-3xl text-lg leading-8 text-slate-600 sm:text-xl">
              Frameworks, campaign breakdowns, case-study style lessons, and measurement ideas from the same team building EIC’s performance advertising system.
            </p>
          </div>
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-center gap-3 text-sm font-bold uppercase tracking-[0.22em] text-brand-orange">
            <Download className="h-5 w-5" />
            Latest resource
          </div>
          <Link
            href={latestDownload.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group grid overflow-hidden rounded-[2rem] border border-brand-forest/10 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-2xl hover:shadow-brand-forest/10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]"
          >
            <div className="aspect-[1.65] overflow-hidden bg-brand-forest/5 md:aspect-auto md:min-h-[22rem]">
              <img
                src={latestDownload.image}
                alt={latestDownload.title}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
            <div className="flex flex-col justify-center p-7 sm:p-10">
              <p className="text-sm font-bold text-brand-orange">{formatResourceDate(latestDownload.publishedAt)}</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-brand-forest sm:text-4xl">{latestDownload.title}</h2>
              <p className="mt-5 text-lg leading-8 text-slate-600">{latestDownload.copy}</p>
              <span className="mt-8 inline-flex w-fit items-center gap-2 rounded-full bg-brand-forest px-5 py-3 text-sm font-bold text-white shadow-sm transition-transform group-hover:-translate-y-0.5">
                Download case study
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        </div>
      </section>

      <section className="px-5 pb-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-center gap-3 text-sm font-bold uppercase tracking-[0.22em] text-brand-orange">
            <Sparkles className="h-5 w-5" />
            Featured reads
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {featured.map((post) => (
              <Link
                key={post.slug}
                href={`/resources/${post.slug}`}
                className="group overflow-hidden rounded-[2rem] border border-brand-forest/10 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-2xl hover:shadow-brand-forest/10"
              >
                {post.imageUrl ? (
                  <div className="aspect-[1.65] overflow-hidden bg-brand-forest/5">
                    <img src={post.imageUrl} alt={post.imageAltText || post.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                  </div>
                ) : null}
                <div className="p-7">
                  <p className="text-sm font-bold text-brand-orange">{formatResourceDate(post.publishedAt)}</p>
                  <h2 className="mt-3 text-2xl font-semibold tracking-[-0.035em] text-brand-forest">{post.title}</h2>
                  <p className="mt-4 line-clamp-3 leading-7 text-slate-600">{post.description}</p>
                  <span className="mt-7 inline-flex items-center gap-2 font-bold text-brand-forest">
                    Read article
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-center gap-3 text-sm font-bold uppercase tracking-[0.22em] text-brand-orange">
            <Network className="h-5 w-5" />
            Browse by topic
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            {clusterSections.map((section) => (
              <section key={section.cluster} id={section.cluster} className="rounded-[2rem] border border-brand-forest/10 bg-white p-7 shadow-sm sm:p-8 lg:last:col-span-2">
                <h2 className="text-2xl font-semibold tracking-[-0.04em] text-brand-forest sm:text-3xl">{section.title}</h2>
                <p className="mt-3 max-w-2xl leading-7 text-slate-600">{section.description}</p>
                <div className="mt-6 space-y-3">
                  {section.posts.map((post) => (
                    <Link key={post.slug} href={`/resources/${post.slug}`} className="group flex items-start justify-between gap-4 rounded-2xl bg-[#f7f4ef] p-4 transition hover:bg-brand-forest hover:text-white">
                      <span className="font-bold leading-6">{post.title}</span>
                      <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-brand-orange transition-transform group-hover:translate-x-1" />
                    </Link>
                  ))}
                </div>
                <Link href={`/resources/topics/${section.cluster}`} className="mt-6 inline-flex items-center gap-2 font-bold text-brand-orange">
                  Browse all {resourceClusters[section.cluster].length} {section.title.toLowerCase()} resources
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link href={section.commercialPath} className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-brand-forest">
                  Connect this topic to your agency offer
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </section>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-center gap-3 text-sm font-bold uppercase tracking-[0.22em] text-brand-orange">
            <Search className="h-5 w-5" />
            All resources
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {rest.map((post) => (
              <Link
                key={post.slug}
                href={`/resources/${post.slug}`}
                className="group rounded-[1.5rem] border border-brand-forest/10 bg-white/80 p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:bg-white hover:shadow-xl hover:shadow-brand-forest/10"
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">{formatResourceDate(post.publishedAt)}</p>
                <h2 className="mt-3 text-xl font-semibold tracking-[-0.03em] text-brand-forest">{post.title}</h2>
                <p className="mt-3 line-clamp-2 leading-7 text-slate-600">{post.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section id="downloads" className="px-5 pb-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-center gap-3 text-sm font-bold uppercase tracking-[0.22em] text-brand-orange">
            <Download className="h-5 w-5" />
            Downloads
          </div>
          <div className="grid gap-5 lg:grid-cols-3">
            {[
              { image: '/resources/assets/adding-paid-media-agency-checklist.svg', title: 'Adding Paid Media to Your Agency - A Checklist on How to Start', copy: 'Download the complete checklist and cover these 5 key areas.', href: 'https://drive.google.com/file/d/1xe7cdv-iq5ZVrCP-CJshmOtyTYlgsh3p/view?usp=drive_link' },
              { image: '/resources/assets/white-label-agency-hiring-checklist.svg', title: 'The Complete Checklist for Hiring a White Label Paid Media Agency', copy: 'Download the complete checklist for the areas you need to cover when making this decision.', href: 'https://drive.google.com/file/d/1X-a6YSF9OXJmE0eSbHpQ26koqKnH9c5x/view?usp=drive_link' },
              { image: '/resources/assets/tool-manufacturer-case-study.jpg', title: 'Tool Manufacturer Case Study', copy: 'How A Tool Manufacturer Doubled Leads and Cut Cost-Per-Lead by 46% Without Increasing Ad Spend', href: 'https://drive.google.com/file/d/1cTeCNYb5hueGAI5RKX1S_I9NywXiOBA5/view?usp=sharing' },
              { image: '/resources/assets/Blueprint_Thumb_07_16.svg', title: 'Marketing Funnel Blueprint', copy: 'A full digital advertising guide for every stage of the funnel including metrics, creative and channels to track.', href: 'https://drive.google.com/file/d/1dxrrOx7IyosSraMhZkKRhhfqNImJ7ufd/view?usp=drive_link' },
              { image: '/resources/assets/Ads_Funnel_Thumb_07_16.svg', title: 'Where to Run Ads Online', copy: 'A quick and easy strategic guide to where to run ads online when beginning your digital advertising journey.', href: 'https://drive.google.com/file/d/1BYvBh1J5S2SKidXQ6iOYmU7PeSVOFeA7/view?usp=drive_link' },
              { image: '/resources/assets/DCO_07_16.svg', title: 'How to Implement DCO', copy: 'A simple one-pager on Dynamic Creative Optimization and where to implement to build an ongoing creative optimization engine.', href: 'https://drive.google.com/file/d/1-fYf-jJdciOn7_a4NNHq_38wfuSS0vFv/view?usp=drive_link' },
              { image: '/resources/assets/5_things_marketing.svg', title: '5 Things You Need for Paid Ads', copy: 'Every marketing team need to have these 5 areas covered and in place before they start to run paid ads.', href: 'https://drive.google.com/file/d/1wiCQG99UEveyWkfQbihX4VsDarsm4glZ/view?usp=drive_link' },
              { image: '/resources/assets/checklist.svg', title: 'Your Ad Optimization Checklist', copy: 'Our checklist with 6 to-dos to eliminate ad spend waste and spend more efficiently in your digital ad efforts.', href: 'https://drive.google.com/file/d/1mi1bM8V4uVTKZPSDlHuNnb3suw8I7feU/view?usp=drive_link' },
              { image: '/resources/assets/attribution.svg', title: 'Why Attribution Matters', copy: "Learn why proper attribution tracking matters and find out the metrics to track in each stage of the funnel so you're not killing your return.", href: 'https://drive.google.com/file/d/1DOVSCXtfG2QOBc3Kc3DAuqNjGcDRvNoZ/view?usp=drive_link' },
            ].map((item) => (
              <div
                key={item.title}
                className="group overflow-hidden rounded-[2rem] border border-brand-forest/10 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-2xl hover:shadow-brand-forest/10"
              >
                <div className="aspect-[1.65] overflow-hidden bg-brand-forest/5">
                  <img src={item.image} alt={item.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </div>
                <div className="p-7">
                  <h2 className="text-2xl font-semibold tracking-[-0.035em] text-brand-forest">{item.title}</h2>
                  <p className="mt-4 leading-7 text-slate-600">{item.copy}</p>
                  <Link
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-7 inline-flex items-center gap-2 rounded-full bg-brand-forest px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-transform hover:-translate-y-0.5"
                  >
                    Download
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
