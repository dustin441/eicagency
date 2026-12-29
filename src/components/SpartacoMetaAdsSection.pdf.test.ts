import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import SpartacoMetaAdsSection from './SpartacoMetaAdsSection.tsx';
import { SpartacoPdfContext } from './SpartacoPdfContext.tsx';
import type { SpartacoMetaAd } from '../services/spartaco-analytics.ts';

// Synthetic inventory only: no private captions, metrics or brand assets.
const ads = Array.from({ length: 15 }, (_, i) => ({
  adId: `fixture-${i + 1}`, brand: 'Fixture',
  adName: `Inventory card ${i + 1}`, headline: `InventoryMarker${i + 1}End`,
  campaignName: 'Fixture campaign', adsetName: 'Fixture ad set', primaryText: 'Fixture copy',
  finalCreativeLink: '', destinationUrl: '', ctaType: '', isVideo: false,
  videoId: '', videoUrl: '', previewUrl: '', cost: 15 - i,
  leads: 0, purchases: 0, clicks: 1, impressions: 100,
})) as SpartacoMetaAd[];

for (const pdf of [false, true]) {
  test(`${pdf ? 'PDF' : 'interactive'} gallery renders ${pdf ? 'all 15' : 'default 12'} individual paid cards without a click`, () => {
    const html = renderToStaticMarkup(createElement(SpartacoPdfContext.Provider, { value: pdf },
      createElement(SpartacoMetaAdsSection, { brand: 'Fixture', mode: 'LEAD', ads })));
    for (let i = 1; i <= (pdf ? 15 : 12); i++) assert.ok(html.includes(`InventoryMarker${i}End`), `missing card ${i}`);
    assert.equal(html.includes('InventoryMarker15End'), pdf);
    assert.equal(html.includes('Show all'), !pdf);
  });
}
