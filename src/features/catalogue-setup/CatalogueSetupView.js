'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { PageHeader } from '@/components/layout/PageHeader';
import { SlidePanels } from '@/components/ui/SlidePanels';
import { Tabs } from '@/components/ui/Tabs';

import { BrandsPanel } from './BrandsPanel';
import { RangesPanel } from './RangesPanel';
import { SpecificationsPanel } from './SpecificationsPanel';
import { TagsPanel } from './TagsPanel';

const TABS = [
  { value: 'brands', label: 'Brands', panel: BrandsPanel },
  { value: 'tags', label: 'Tags', panel: TagsPanel },
  { value: 'specifications', label: 'Specifications', panel: SpecificationsPanel },
  { value: 'ranges', label: 'Restricted ranges', panel: RangesPanel },
];

/** Brands, tags, specification definitions and restricted ranges (catalogue taxonomy). */
export function CatalogueSetupView() {
  const requested = useSearchParams().get('tab');
  const [tab, setTab] = useState(TABS.some((t) => t.value === requested) ? requested : 'brands');
  const index = TABS.findIndex((t) => t.value === tab);
  const Panel = TABS[index].panel;

  return (
    <>
      <PageHeader
        title="Catalogue setup"
        description="The brands, tags, specifications and restricted ranges that products are described with."
      />
      <Tabs tabs={TABS} value={tab} onChange={setTab} ariaLabel="Catalogue setup" idBase="setup" className="mb-4" />
      <SlidePanels index={index} panelKey={tab} id="setup-panel" labelledBy={`setup-tab-${tab}`}>
        <Panel />
      </SlidePanels>
    </>
  );
}
