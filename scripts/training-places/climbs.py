"""Finds climbs: from each local top the best way down over walkable paths."""

import heapq
from collections import defaultdict
from dataclasses import dataclass
from multiprocessing import Pool

import numpy as np
from scipy.sparse import csr_matrix

MIN_CLIMB_M = 10
MAX_LENGTH_M = 1_200
MIN_GRADE = 0.035
# Gentler than this counts for less when the best way down is chosen.
FULL_GRADE = 0.06
# A path may rise this much on the way down, or the noise of the height would cut every climb.
WOBBLE_M = 0.7
# Steeper is no path but a wall or a tunnel under a dyke.
CLIFF_GRADE = 0.6

_graph = None


@dataclass
class Climb:
    path: list  # node numbers, the foot first
    gain: float
    length: float

    @property
    def score(self):
        return self.gain * min(1, self.gain / self.length / FULL_GRADE)


def _best_way_down(top):
    starts, ends, lengths, z = _graph
    distance, previous, done, queue = {top: 0.0}, {}, set(), [(0.0, top)]
    best = None
    while queue:
        length, node = heapq.heappop(queue)
        if node in done:
            continue
        done.add(node)
        gain = float(z[top] - z[node])
        if length > 20 and gain / length >= MIN_GRADE:
            climb = Climb([node], gain, length)
            if best is None or climb.score > best.score:
                best = climb
        for i in range(starts[node], starts[node + 1]):
            other, further = int(ends[i]), length + float(lengths[i])
            if further <= MAX_LENGTH_M and further < distance.get(other, np.inf):
                distance[other], previous[other] = further, node
                heapq.heappush(queue, (further, other))
    if best is None or best.gain < MIN_CLIMB_M:
        return None
    while best.path[-1] != top:
        best.path.append(previous[best.path[-1]])
    return best


def _tops(x, y, z):
    """The highest node per 100 m square, where the ground around it lies at least a climb lower."""
    known = np.flatnonzero(np.isfinite(z))
    square = np.floor(x / 100).astype(np.int64) * 10**6 + np.floor(y / 100).astype(np.int64)
    order = known[np.lexsort((-z[known], square[known]))]
    top = order[np.r_[True, np.diff(square[order]) != 0]]
    wide = np.floor(x / 600).astype(np.int64) * 10**6 + np.floor(y / 600).astype(np.int64)
    lowest = defaultdict(lambda: np.inf)
    for key, height in zip(wide[known].tolist(), z[known].tolist()):
        lowest[key] = min(lowest[key], height)
    around = np.array([min(lowest.get(k + i * 10**6 + j, np.inf) for i in (-1, 0, 1) for j in (-1, 0, 1)) for k in wide[top].tolist()])
    return top[z[top] - around >= MIN_CLIMB_M]


def find(ways, z):
    global _graph
    a, b = ways.edges[:, 0], ways.edges[:, 1]
    length = np.hypot(ways.x[a] - ways.x[b], ways.y[a] - ways.y[b])
    ok = (length < 400) & np.isfinite(z[a]) & np.isfinite(z[b])
    a, b, length = a[ok], b[ok], np.maximum(length[ok], 0.5)
    drop = z[a] - z[b]
    flat_enough = np.abs(drop) / np.maximum(length, 10) <= CLIFF_GRADE
    there, back = (drop > -WOBBLE_M) & flat_enough, (drop < WOBBLE_M) & flat_enough
    graph = csr_matrix(
        (np.r_[length[there], length[back]].astype(np.float32), (np.r_[a[there], b[back]], np.r_[b[there], a[back]])),
        shape=(len(ways.x),) * 2,
    )
    _graph = graph.indptr, graph.indices, graph.data, z
    with Pool() as pool:
        found = pool.map(_best_way_down, _tops(ways.x, ways.y, z).tolist(), 500)
    return sorted((c for c in found if c), key=lambda c: (-c.score, c.path))
