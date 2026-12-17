'use client';

/**
 * This configuration is used for the Sanity Studio mounted at /studio
 */

import { dashboardTool } from "@sanity/dashboard";
import { vercelWidget } from "sanity-plugin-dashboard-widget-vercel";
import { defineConfig } from 'sanity';
import { structureTool } from 'sanity/structure';
import { EditIcon } from '@sanity/icons';
import { unsplashImageAsset } from 'sanity-plugin-asset-source-unsplash';

import { PortfolioBatchEdit } from './sanity/components/PortfolioBatchEdit';
import { apiVersion, dataset, projectId } from './sanity/env';
import { schema } from './sanity/schemaTypes';
import { structure } from './sanity/structure';

export default defineConfig({
  basePath: '/studio',
  projectId: projectId!,
  dataset: dataset!,
  schema,
  tools: [{ name: 'batch-edit', title: 'Batch edit', icon: EditIcon, component: PortfolioBatchEdit }],
  plugins: [
    structureTool({ structure }),
    unsplashImageAsset(),
    dashboardTool({
      widgets: [
        vercelWidget(),
      ],
    }),
  ],
});
