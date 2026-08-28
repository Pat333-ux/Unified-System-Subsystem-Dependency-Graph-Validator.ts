// Unified-System-Subsystem-Dependency-Graph-Validator.ts
// SAIA-Class 300 — deterministic subsystem dependency graph validator.

export interface DependencyNode {
  nodeId: string;
  nodeHash: string;              // deterministic representation of node state
  timestampIso: string;
}

export interface DependencyEdge {
  fromNodeId: string;            // dependent
  toNodeId: string;              // dependency
  edgeHash: string;              // deterministic representation of edge state
  timestampIso: string;
}

export interface DependencyGraphPacket {
  packetId: string;
  engineId: string;
  subsystemId: string;
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  allowedDependencies: Record<string, string[]>; 
  // Example: { "SERVICE_A": ["SERVICE_B", "SERVICE_C"] }
  requireAcyclic: boolean;
  timestampIso: string;
}

export type DependencyGraphStatus =
  | "DEPENDENCY_GRAPH_VALID"
  | "DEPENDENCY_MISSING"
  | "DEPENDENCY_ILLEGAL"
  | "DEPENDENCY_CYCLE"
  | "DEPENDENCY_CORRUPTION"
  | "INVALID_DEPENDENCY_GRAPH"
  | "TIMESTAMP_ERROR";

export interface DependencyGraphRuling {
  rulingId: string;
  packetId: string;
  status: DependencyGraphStatus;
  details: string;
  issuedAtIso: string;
  issuedByEngineId: string;
}

export interface DependencyGraphConfig {
  engineId: string;
  corruptionThreshold: number; // allowable node/edge hash drift
}

export class UnifiedSystemSubsystemDependencyGraphValidator {
  private readonly config: DependencyGraphConfig;

  constructor(config: DependencyGraphConfig) {
    this.config = config;
  }

  public evaluate(packet: DependencyGraphPacket): DependencyGraphRuling {
    const status = this.resolveStatus(packet);

    return {
      rulingId: this.generateRulingId(packet),
      packetId: packet.packetId,
      status,
      details: this.describe(status),
      issuedAtIso: new Date().toISOString(),
      issuedByEngineId: this.config.engineId,
    };
  }

  private resolveStatus(packet: DependencyGraphPacket): DependencyGraphStatus {
    if (!packet.timestampIso) return "TIMESTAMP_ERROR";

    if (!packet.nodes || !packet.edges) {
      return "INVALID_DEPENDENCY_GRAPH";
    }

    const nodeMap = new Map(packet.nodes.map(n => [n.nodeId, n]));
    let corruptionDetected = false;

    // Basic structural + legality checks
    for (const edge of packet.edges) {
      const from = nodeMap.get(edge.fromNodeId);
      const to = nodeMap.get(edge.toNodeId);

      if (!from || !to) return "DEPENDENCY_MISSING";

      const fromTime = new Date(from.timestampIso).getTime();
      const toTime = new Date(to.timestampIso).getTime();
      const edgeTime = new Date(edge.timestampIso).getTime();

      if (isNaN(fromTime) || isNaN(toTime) || isNaN(edgeTime)) {
        return "TIMESTAMP_ERROR";
      }

      if (edgeTime < fromTime || edgeTime < toTime) {
        return "INVALID_DEPENDENCY_GRAPH";
      }

      const allowed = packet.allowedDependencies[from.nodeId];
      if (!allowed || !allowed.includes(to.nodeId)) {
        return "DEPENDENCY_ILLEGAL";
      }

      const drift = this.computeHashDrift(from.nodeHash, to.nodeHash);
      if (drift > this.config.corruptionThreshold) {
        corruptionDetected = true;
      }
    }

    // Cycle detection (if required)
    if (packet.requireAcyclic) {
      const adjacency: Record<string, string[]> = {};
      for (const edge of packet.edges) {
        if (!adjacency[edge.fromNodeId]) adjacency[edge.fromNodeId] = [];
        adjacency[edge.fromNodeId].push(edge.toNodeId);
      }

      const visited = new Set<string>();
      const stack = new Set<string>();

      const hasCycle = (nodeId: string): boolean => {
        if (!visited.has(nodeId)) {
          visited.add(nodeId);
          stack.add(nodeId);

          const neighbors = adjacency[nodeId] || [];
          for (const neighbor of neighbors) {
            if (!visited.has(neighbor) && hasCycle(neighbor)) return true;
            if (stack.has(neighbor)) return true;
          }
        }
        stack.delete(nodeId);
        return false;
      };

      for (const node of packet.nodes) {
        if (hasCycle(node.nodeId)) {
          return "DEPENDENCY_CYCLE";
        }
      }
    }

    if (corruptionDetected) return "DEPENDENCY_CORRUPTION";

    return "DEPENDENCY_GRAPH_VALID";
  }

  private computeHashDrift(a: string, b: string): number {
    const len = Math.min(a.length, b.length);
    let diff = 0;
    for (let i = 0; i < len; i++) {
      if (a[i] !== b[i]) diff++;
    }
    return diff;
  }

  private describe(status: DependencyGraphStatus): string {
    switch (status) {
      case "DEPENDENCY_GRAPH_VALID":
        return "Dependency graph valid; acyclic (if required) and resolvable.";
      case "DEPENDENCY_MISSING":
        return "Missing dependency detected; referenced node not present.";
      case "DEPENDENCY_ILLEGAL":
        return "Illegal dependency detected; not permitted by dependency rules.";
      case "DEPENDENCY_CYCLE":
        return "Dependency cycle detected; acyclicity requirement violated.";
      case "DEPENDENCY_CORRUPTION":
        return "Dependency corruption detected; node/edge hash drift exceeded threshold.";
      case "INVALID_DEPENDENCY_GRAPH":
        return "Dependency graph missing or invalid.";
      case "TIMESTAMP_ERROR":
        return "Missing or invalid timestamp.";
    }
  }

  private generateRulingId(packet: DependencyGraphPacket): string {
    return `DEPGRAPH-${this.config.engineId}-${packet.packetId}-${Date.now()}`;
  }
}

export const DEFAULT_DEPENDENCY_GRAPH_CONFIG: DependencyGraphConfig = {
  engineId: "Unified-System-Subsystem-Dependency-Graph-Validator-Class-300",
  corruptionThreshold: 13,
};
