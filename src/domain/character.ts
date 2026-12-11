/** Where something is: on a node, or at a progress point along an edge. */
export type Position =
  | { kind: 'node'; location_id: string }
  | { kind: 'edge'; route_id: string; /** 0..1 from `from_id` to `to_id`. */ progress: number };

export interface Character {
  id: string;
  name: string;
  level: number;
  hp: number;
  max_hp: number;
  mp: number;
  max_mp: number;
  position: Position;
}
