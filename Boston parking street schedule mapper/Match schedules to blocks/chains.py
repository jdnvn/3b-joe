"""Linear referencing along a street: chain its segments, station them, cut blocks, offset kerbs.

The city's sweeping schedule locates each block as a pair of distances in feet along the
street (`losta`/`hista`). To use those we need the street as one ordered line with a known
origin and direction, which is what a chain is. Coordinates are converted to metres with a
local equirectangular approximation, accurate to well under a metre across Boston.
"""

import math

FEET_PER_METRE = 1.0 / 0.3048
METRES_PER_DEG_LAT = 111132.0


def metres_per_deg_lon(latitude):
    return 111320.0 * math.cos(math.radians(latitude))


def node_key(point):
    return (round(point[0], 6), round(point[1], 6))


def build_chains(segments):
    """Thread segments into ordered runs, walking through junctions of degree two.

    A junction where three or more of the street's own segments meet ends a chain: there is
    no single continuation, and guessing one would station the street wrongly.
    """
    endpoints = {}
    for segment in segments:
        for end in ("head", "tail"):
            point = segment["coords"][0] if end == "head" else segment["coords"][-1]
            endpoints.setdefault(node_key(point), []).append((segment["id"], end))

    by_id = {segment["id"]: segment for segment in segments}
    used = set()
    chains = []

    def step(node, exclude):
        candidates = [
            (segment_id, end)
            for segment_id, end in endpoints.get(node, [])
            if segment_id not in used and segment_id != exclude
        ]
        return candidates[0] if len(candidates) == 1 else None

    for seed in segments:
        if seed["id"] in used:
            continue
        used.add(seed["id"])
        chain = [(seed, False)]

        for forwards in (True, False):
            current = seed
            reversed_current = False
            while True:
                coords = current["coords"]
                tail = coords[-1] if forwards != reversed_current else coords[0]
                found = step(node_key(tail), current["id"])
                if not found:
                    break
                segment_id, end = found
                nxt = by_id[segment_id]
                used.add(segment_id)
                # Joining at the next segment's tail means it runs against our direction.
                reversed_next = end == "tail"
                link = (nxt, reversed_next if forwards else not reversed_next)
                if forwards:
                    chain.append(link)
                else:
                    chain.insert(0, link)
                current = nxt
                reversed_current = reversed_next

        chains.append(chain)
    return chains


def chain_points(chain):
    points = []
    for segment, is_reversed in chain:
        coords = list(reversed(segment["coords"])) if is_reversed else segment["coords"]
        for point in coords:
            if not points or node_key(points[-1]) != node_key(point):
                points.append(point)
    return points


def stations(points):
    """Cumulative distance in feet along a polyline."""
    result = [0.0]
    for a, b in zip(points, points[1:]):
        scale = metres_per_deg_lon((a[1] + b[1]) / 2.0)
        dx = (b[0] - a[0]) * scale
        dy = (b[1] - a[1]) * METRES_PER_DEG_LAT
        result.append(result[-1] + math.hypot(dx, dy) * FEET_PER_METRE)
    return result


def address_at(link, end):
    """Address number at one end of a link, following the direction it runs in the chain."""
    segment, is_reversed = link
    side = "right" if is_reversed else "left"
    other = "left" if is_reversed else "right"
    forward_index = 1 if is_reversed else 0
    index = forward_index if end == "head" else 1 - forward_index
    for values in (segment[side], segment[other]):
        if values[index]:
            return values[index]
    return None


def orient(chain):
    """Point the chain the way the city stations it: from the low-address end upwards."""
    ascending = 0
    descending = 0
    previous = None
    for link in chain:
        value = address_at(link, "head") or address_at(link, "tail")
        if value is None:
            continue
        if previous is not None:
            if value > previous:
                ascending += 1
            elif value < previous:
                descending += 1
        previous = value
    if descending > ascending:
        return [(segment, not is_reversed) for segment, is_reversed in reversed(chain)]
    return chain


def left_parity(chain):
    """Which parity of house number lies on the left of the chain's direction of travel."""
    odd = 0
    even = 0
    for segment, is_reversed in chain:
        values = segment["right"] if is_reversed else segment["left"]
        for value in values:
            if value:
                if value % 2:
                    odd += 1
                else:
                    even += 1
    if odd == even:
        return None
    return "odd" if odd > even else "even"


def chain_sort_key(chain):
    values = [value for link in chain for value in (address_at(link, "head"), address_at(link, "tail")) if value]
    return min(values) if values else math.inf


def clip(points, marks, low, high):
    """The part of a polyline lying between two stations, cutting mid-edge where needed."""
    if high <= low:
        return []
    result = []
    for index in range(len(points) - 1):
        start = marks[index]
        end = marks[index + 1]
        span = end - start
        if span <= 0 or end <= low or start >= high:
            continue
        a = points[index]
        b = points[index + 1]

        def at(station):
            fraction = (station - start) / span
            return [a[0] + (b[0] - a[0]) * fraction, a[1] + (b[1] - a[1]) * fraction]

        first = at(max(low, start))
        last = at(min(high, end))
        if not result:
            result.append(first)
        elif node_key(result[-1]) != node_key(first):
            result.append(first)
        if node_key(last) != node_key(result[-1]):
            result.append(last)
    return result if len(result) >= 2 else []


def crossing_marks(points, marks, crossings):
    """Stations where this chain meets a different street, plus its own two ends."""
    result = [marks[0], marks[-1]]
    for point, mark in zip(points, marks):
        if node_key(point) in crossings:
            result.append(mark)
    return sorted(set(result))


def spans(low, high, crossing, trim_feet, minimum_feet):
    """Split [low, high] at crossings and pull each cut end back out of the junction.

    Kerbs meet at a corner rather than running through it, so a block that ends at an
    intersection has to stop short of it — otherwise the colour of one street's schedule
    carries across the mouth of the next.
    """
    breaks = [mark for mark in crossing if low < mark < high]
    edges = [low] + breaks + [high]
    result = []
    for start, end in zip(edges, edges[1:]):
        if end - start <= 0:
            continue
        pull_start = trim_feet if any(abs(start - mark) < 1.0 for mark in crossing) else 0.0
        pull_end = trim_feet if any(abs(end - mark) < 1.0 for mark in crossing) else 0.0
        room = end - start - minimum_feet
        if room <= 0:
            result.append((start, end))
            continue
        wanted = pull_start + pull_end
        if wanted > room:
            share = room / wanted
            pull_start *= share
            pull_end *= share
        result.append((start + pull_start, end - pull_end))
    return result


def offset(points, metres):
    """Shift a polyline sideways — positive is left of the direction of travel."""
    if metres == 0.0:
        return [[round(x, 6), round(y, 6)] for x, y in points]

    normals = []
    for index in range(len(points) - 1):
        a = points[index]
        b = points[index + 1]
        scale = metres_per_deg_lon((a[1] + b[1]) / 2.0)
        dx = (b[0] - a[0]) * scale
        dy = (b[1] - a[1]) * METRES_PER_DEG_LAT
        length = math.hypot(dx, dy)
        normals.append((-dy / length, dx / length) if length else (0.0, 0.0))

    result = []
    for index, point in enumerate(points):
        adjacent = [n for n in (normals[index - 1] if index else None, normals[index] if index < len(normals) else None) if n]
        nx = sum(n[0] for n in adjacent)
        ny = sum(n[1] for n in adjacent)
        length = math.hypot(nx, ny)
        if length:
            nx /= length
            ny /= length
        scale = metres_per_deg_lon(point[1])
        result.append(
            [
                round(point[0] + nx * metres / scale, 6),
                round(point[1] + ny * metres / METRES_PER_DEG_LAT, 6),
            ]
        )
    return result
