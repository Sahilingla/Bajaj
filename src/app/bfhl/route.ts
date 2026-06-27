import { NextRequest, NextResponse } from "next/server";
import { identityConfig } from "../../config/identity";

// Support OPTIONS for preflight requests (CORS)
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

interface Edge {
  parent: string;
  child: string;
  raw: string;
  originalIndex: number;
}

export async function POST(req: NextRequest) {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  try {
    const body = await req.json();
    const data = body.data;

    if (!data || !Array.isArray(data)) {
      return NextResponse.json(
        { error: "Invalid request body. 'data' must be an array of strings." },
        { status: 400, headers }
      );
    }

    const invalid_entries: string[] = [];
    const duplicate_edges: string[] = [];
    const valid_edges: Edge[] = [];

    const seen_pairs = new Set<string>();
    const duplicate_seen = new Set<string>();

    // 1. Validation & Deduplication
    for (let i = 0; i < data.length; i++) {
      const entry = String(data[i]).trim();
      
      // Check general regex format
      if (!/^[A-Z]->[A-Z]$/.test(entry)) {
        invalid_entries.push(entry);
        continue;
      }

      const [parent, child] = entry.split("->");

      // Check self-loop
      if (parent === child) {
        invalid_entries.push(entry);
        continue;
      }

      const pairKey = `${parent}->${child}`;

      if (seen_pairs.has(pairKey)) {
        if (!duplicate_seen.has(pairKey)) {
          duplicate_edges.push(pairKey);
          duplicate_seen.add(pairKey);
        }
      } else {
        seen_pairs.add(pairKey);
        valid_edges.push({
          parent,
          child,
          raw: entry,
          originalIndex: i,
        });
      }
    }

    // 2. Multi-Parent Discarding (First encountered wins)
    const active_edges: Edge[] = [];
    const parentOf = new Map<string, string>();

    for (const edge of valid_edges) {
      if (parentOf.has(edge.child)) {
        // Silently discard subsequent parent edges
        continue;
      } else {
        parentOf.set(edge.child, edge.parent);
        active_edges.push(edge);
      }
    }

    // 3. Find Connected Components (Groups) in the Undirected active graph
    const all_nodes = new Set<string>();
    for (const edge of active_edges) {
      all_nodes.add(edge.parent);
      all_nodes.add(edge.child);
    }

    const undirected_adj = new Map<string, Set<string>>();
    for (const node of all_nodes) {
      undirected_adj.set(node, new Set());
    }

    for (const edge of active_edges) {
      undirected_adj.get(edge.parent)!.add(edge.child);
      undirected_adj.get(edge.child)!.add(edge.parent);
    }

    const visited = new Set<string>();
    const components: string[][] = [];

    for (const node of all_nodes) {
      if (!visited.has(node)) {
        const comp: string[] = [];
        const queue = [node];
        visited.add(node);

        while (queue.length > 0) {
          const u = queue.shift()!;
          comp.push(u);
          const neighbors = undirected_adj.get(u);
          if (neighbors) {
            for (const v of neighbors) {
              if (!visited.has(v)) {
                visited.add(v);
                queue.push(v);
              }
            }
          }
        }
        components.push(comp);
      }
    }

    // Map each component to its minimum original index among its active edges to preserve input order
    const componentWithOrder = components.map((comp) => {
      const compNodes = new Set(comp);
      let minIndex = Infinity;

      for (const edge of active_edges) {
        if (compNodes.has(edge.parent) || compNodes.has(edge.child)) {
          if (edge.originalIndex < minIndex) {
            minIndex = edge.originalIndex;
          }
        }
      }

      return { comp, minIndex };
    });

    // Sort components by their minimum original edge index
    componentWithOrder.sort((a, b) => a.minIndex - b.minIndex);

    // 4. Build Tree / Detect Cycles for each Component
    interface HierarchyItem {
      root: string;
      tree: Record<string, unknown>;
      depth?: number;
      has_cycle?: boolean;
    }
    const hierarchies: HierarchyItem[] = [];
    let total_trees = 0;
    let total_cycles = 0;
    let maxDepth = -1;
    let largest_tree_root = "";

    // Build directed adj list for active edges
    const directed_adj = new Map<string, Set<string>>();
    for (const node of all_nodes) {
      directed_adj.set(node, new Set());
    }
    for (const edge of active_edges) {
      directed_adj.get(edge.parent)!.add(edge.child);
    }

    // Helper functions for trees
    function buildTreeObject(node: string): Record<string, unknown> {
      const childrenSet = directed_adj.get(node);
      if (!childrenSet || childrenSet.size === 0) return {};
      const children = Array.from(childrenSet).sort();
      const treeObj: Record<string, unknown> = {};
      for (const child of children) {
        treeObj[child] = buildTreeObject(child);
      }
      return treeObj;
    }

    function calculateDepth(node: string): number {
      const childrenSet = directed_adj.get(node);
      if (!childrenSet || childrenSet.size === 0) return 1;
      let maxChildDepth = 0;
      for (const child of childrenSet) {
        maxChildDepth = Math.max(maxChildDepth, calculateDepth(child));
      }
      return 1 + maxChildDepth;
    }

    for (const item of componentWithOrder) {
      const comp = item.comp;
      const roots: string[] = [];
      for (const node of comp) {
        if (!parentOf.has(node)) {
          roots.push(node);
        }
      }

      if (roots.length === 0) {
        // Cyclic Group
        total_cycles++;
        const cycleRoot = [...comp].sort()[0];
        hierarchies.push({
          root: cycleRoot,
          tree: {},
          has_cycle: true,
        });
      } else {
        // Tree Component
        total_trees++;
        // There should be exactly 1 root, pick roots[0]
        const rootNode = roots[0];
        const treeObj = { [rootNode]: buildTreeObject(rootNode) };
        const depth = calculateDepth(rootNode);

        hierarchies.push({
          root: rootNode,
          tree: treeObj,
          depth,
        });

        // Determine largest tree root
        if (depth > maxDepth) {
          maxDepth = depth;
          largest_tree_root = rootNode;
        } else if (depth === maxDepth) {
          // Tiebreaker: lexicographically smaller root
          if (rootNode < largest_tree_root) {
            largest_tree_root = rootNode;
          }
        }
      }
    }

    const response = {
      user_id: identityConfig.userId,
      email_id: identityConfig.emailId,
      college_roll_number: identityConfig.collegeRollNumber,
      hierarchies,
      invalid_entries,
      duplicate_edges,
      summary: {
        total_trees,
        total_cycles,
        largest_tree_root,
      },
    };

    return NextResponse.json(response, { headers });
  } catch (error: unknown) {
    console.error("API Error:", error);
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      { error: "Internal server error: " + message },
      { status: 500, headers }
    );
  }
}
