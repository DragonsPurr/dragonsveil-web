'use client';

import { PORTFOLIO_MEDIUMS } from '@/app/lib/portfolio-mediums';
import { Box, Button, Card, Checkbox, Container, Dialog, Flex, Grid, Select, Spinner, Stack, Text, useToast } from '@sanity/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useClient } from 'sanity';
import { apiVersion } from '../env';
import { urlFor } from '../lib/image';
import {
  BATCH_ITEMS_GROQ,
  toBatchItems,
  toPatch,
  type BatchChanges,
  type BatchItem,
  type PortfolioDoc,
} from '../lib/portfolio-batch';

const CLIENT_OPTIONS = { apiVersion };

/** Select value for "no art type", both as a filter and as a change. */
const NONE = 'none';

function mediumTitle(value: string | null): string {
  return PORTFOLIO_MEDIUMS.find((medium) => medium.value === value)?.title ?? 'No art type';
}

function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

const mediumOptions = PORTFOLIO_MEDIUMS.map(({ value, title }) => (
  <option key={value} value={value}>
    {title}
  </option>
));

/** Studio tool: tick several portfolio items and change their art type or NSFW status together. */
export function PortfolioBatchEdit() {
  const studioClient = useClient(CLIENT_OPTIONS);
  // `raw` returns drafts and published versions as separate documents, so both can be patched.
  const client = useMemo(() => studioClient.withConfig({ perspective: 'raw', useCdn: false }), [studioClient]);
  const toast = useToast();

  const [items, setItems] = useState<BatchItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [mediumFilter, setMediumFilter] = useState('');
  const [nsfwFilter, setNsfwFilter] = useState('');
  const [newMedium, setNewMedium] = useState('');
  const [newNsfw, setNewNsfw] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const load = useCallback(async () => {
    try {
      setItems(toBatchItems(await client.fetch<PortfolioDoc[]>(BATCH_ITEMS_GROQ)));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load portfolio items');
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = (items ?? []).filter(
    (item) =>
      (!mediumFilter || (item.medium ?? NONE) === mediumFilter) &&
      (!nsfwFilter || item.nsfw === (nsfwFilter === 'yes')),
  );
  const chosen = visible.filter((item) => selected.has(item.id));
  const allSelected = visible.length > 0 && chosen.length === visible.length;

  const changes: BatchChanges = {
    ...(newMedium && { medium: newMedium === NONE ? null : newMedium }),
    ...(newNsfw && { nsfw: newNsfw === 'yes' }),
  };
  const hasChanges = Object.keys(changes).length > 0;
  const becomingPublic = changes.nsfw === false ? chosen.filter((item) => item.nsfw) : [];

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  };

  const apply = async () => {
    setConfirming(false);
    setSaving(true);
    try {
      const patch = toPatch(changes);
      const transaction = client.transaction();
      for (const id of chosen.flatMap((item) => item.docIds)) transaction.patch(id, patch);
      await transaction.commit();
      toast.push({ status: 'success', title: `Updated ${countLabel(chosen.length)}` });
      setSelected(new Set());
      setNewMedium('');
      setNewNsfw('');
    } catch (err) {
      toast.push({
        status: 'error',
        title: 'Nothing was changed',
        description: err instanceof Error ? err.message : undefined,
      });
    }
    await load();
    setSaving(false);
  };

  return (
    <Card height="fill" overflow="auto">
      <Container width={4} padding={4}>
        <Stack space={4}>
          <Stack space={3}>
            <Text as="h1" size={3} weight="bold">
              Batch edit portfolio
            </Text>
            <Text size={1} muted>
              Tick the items to change, choose the new values, then apply. Published items update on the site straight
              away.
            </Text>
          </Stack>

          <Card padding={3} radius={2} border style={{ position: 'sticky', top: 0, zIndex: 1 }}>
            <Stack space={4}>
              <Flex gap={3} align="center" wrap="wrap">
                <Text size={1} weight="semibold">
                  Show
                </Text>
                <Box>
                  <Select
                    fontSize={1}
                    aria-label="Show art type"
                    value={mediumFilter}
                    onChange={(event) => {
                      setMediumFilter(event.currentTarget.value);
                      setSelected(new Set());
                    }}
                  >
                    <option value="">All art types</option>
                    {mediumOptions}
                    <option value={NONE}>No art type</option>
                  </Select>
                </Box>
                <Box>
                  <Select
                    fontSize={1}
                    aria-label="Show NSFW status"
                    value={nsfwFilter}
                    onChange={(event) => {
                      setNsfwFilter(event.currentTarget.value);
                      setSelected(new Set());
                    }}
                  >
                    <option value="">NSFW and not NSFW</option>
                    <option value="yes">NSFW only</option>
                    <option value="no">Not NSFW only</option>
                  </Select>
                </Box>
                <Button
                  mode="ghost"
                  text={allSelected ? 'Clear selection' : `Select all ${visible.length}`}
                  disabled={visible.length === 0 || saving}
                  onClick={() => setSelected(allSelected ? new Set() : new Set(visible.map((item) => item.id)))}
                />
              </Flex>
              <Flex gap={3} align="center" wrap="wrap">
                <Text size={1} weight="semibold">
                  Change
                </Text>
                <Box>
                  <Select
                    fontSize={1}
                    aria-label="New art type"
                    value={newMedium}
                    disabled={saving}
                    onChange={(event) => setNewMedium(event.currentTarget.value)}
                  >
                    <option value="">Keep art type</option>
                    {mediumOptions}
                    <option value={NONE}>Remove art type</option>
                  </Select>
                </Box>
                <Box>
                  <Select
                    fontSize={1}
                    aria-label="New NSFW status"
                    value={newNsfw}
                    disabled={saving}
                    onChange={(event) => setNewNsfw(event.currentTarget.value)}
                  >
                    <option value="">Keep NSFW status</option>
                    <option value="yes">Mark as NSFW</option>
                    <option value="no">Mark as not NSFW</option>
                  </Select>
                </Box>
                <Button
                  tone="primary"
                  text={`Apply to ${countLabel(chosen.length)}`}
                  loading={saving}
                  disabled={saving || !hasChanges || chosen.length === 0}
                  onClick={() => (becomingPublic.length > 0 ? setConfirming(true) : void apply())}
                />
              </Flex>
            </Stack>
          </Card>

          {error ? (
            <Card padding={3} radius={2} tone="critical" border role="alert">
              <Flex gap={3} align="center">
                <Text size={1}>{error}</Text>
                <Button mode="ghost" text="Try again" onClick={() => void load()} />
              </Flex>
            </Card>
          ) : null}

          {!items && !error ? (
            <Flex justify="center" padding={6}>
              <Spinner muted />
            </Flex>
          ) : null}
          {items && visible.length === 0 ? <Text muted>No items match.</Text> : null}

          <Grid columns={[1, 1, 2, 3, 4]} gap={3}>
            {visible.map((item) => (
              <Card
                key={item.id}
                as="label"
                padding={2}
                radius={2}
                border
                tone={selected.has(item.id) ? 'primary' : 'default'}
                style={{ cursor: 'pointer' }}
              >
                <Flex gap={3} align="center">
                  <Checkbox
                    aria-label={item.title}
                    checked={selected.has(item.id)}
                    disabled={saving}
                    onChange={() => toggle(item.id)}
                  />
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Studio UI, already sized by Sanity's CDN
                    <img
                      src={urlFor(item.image).width(128).height(128).fit('crop').auto('format').url()}
                      alt=""
                      width={64}
                      height={64}
                      loading="lazy"
                      style={{ borderRadius: 3, flexShrink: 0 }}
                    />
                  ) : null}
                  <Stack space={3} flex={1} style={{ minWidth: 0, overflowWrap: 'break-word' }}>
                    <Text size={1} weight="semibold">
                      {item.title}
                    </Text>
                    <Text size={1} muted>
                      {[mediumTitle(item.medium), item.nsfw && 'NSFW', !item.published && 'Unpublished']
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </Stack>
                </Flex>
              </Card>
            ))}
          </Grid>
        </Stack>
      </Container>

      {confirming ? (
        <Dialog
          id="batch-edit-confirm"
          header="Show in the main portfolio?"
          width={1}
          onClose={() => setConfirming(false)}
          footer={
            <Flex gap={2} justify="flex-end" padding={3}>
              <Button mode="ghost" text="Cancel" onClick={() => setConfirming(false)} />
              <Button tone="critical" text="Mark as not NSFW" onClick={() => void apply()} />
            </Flex>
          }
        >
          <Box padding={4}>
            <Text>
              {countLabel(becomingPublic.length)} currently marked NSFW will move out of the 18+ gallery, where anyone
              can see {becomingPublic.length === 1 ? 'it' : 'them'} once published.
            </Text>
          </Box>
        </Dialog>
      ) : null}
    </Card>
  );
}
