import {
  filterRattachesOfSegmentation,
  listSegmentationsOfEnfants,
  resolveSegmentation,
  type Segmentation,
} from '@tet/domain/indicateurs';
import type { SousIndicateurNode } from './sous-indicateurs-table.rules';

export const toNodesById = (
  nodes: readonly SousIndicateurNode[]
): Map<number, SousIndicateurNode> =>
  new Map(nodes.map((node) => [node.id, node]));

export const resolveRootSegmentation = ({
  rootId,
  nodes,
  rootSegmentation,
}: {
  rootId: number;
  nodes: readonly SousIndicateurNode[];
  rootSegmentation?: Segmentation;
}): Segmentation | undefined => {
  const nodesById = toNodesById(nodes);
  const root = nodesById.get(rootId);
  if (root === undefined) {
    return undefined;
  }
  const enfants = root.enfantIds.flatMap((id) => nodesById.get(id) ?? []);
  return resolveSegmentation({
    availableSegmentations: listSegmentationsOfEnfants(
      enfants.map(({ categoryNames = [] }) => ({ categoryNames }))
    ),
    requestedSegmentation: rootSegmentation,
  });
};

export const scopeNodesToSegmentation = ({
  rootId,
  nodes,
  rootSegmentation,
}: {
  rootId: number;
  nodes: readonly SousIndicateurNode[];
  rootSegmentation?: Segmentation;
}): SousIndicateurNode[] => {
  const segmentation = resolveRootSegmentation({
    rootId,
    nodes,
    rootSegmentation,
  });
  if (segmentation === undefined) {
    return nodes.filter(({ id }) => id === rootId);
  }
  const nodesById = toNodesById(nodes);
  const rattaches = nodes.flatMap(({ id: parentId, enfantIds }) =>
    enfantIds.filter((id) => nodesById.has(id)).map((id) => ({ id, parentId }))
  );
  const keptIds = new Set([
    rootId,
    ...filterRattachesOfSegmentation({
      parentId: rootId,
      rattaches,
      categoryNamesById: Object.fromEntries(
        nodes.map(({ id, categoryNames = [] }) => [id, categoryNames])
      ),
      segmentation,
    }).map(({ id }) => id),
  ]);
  return nodes
    .filter(({ id }) => keptIds.has(id))
    .map((node) => ({
      ...node,
      enfantIds: node.enfantIds.filter((id) => keptIds.has(id)),
    }));
};
