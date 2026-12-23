# Case Study: Design Uber

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 142 of 182 · Day 162** · Prerequisites: [S3 and Quadtrees (Nearest Neighbours)](../13-s3-and-quadtrees/README.md).

> **Shared workbook** [Location, delivery and reservations · PDF](/notes/sde-program/11-high-level-design/13-s3-and-quadtrees.pdf) · See case 14, “Two riders see the same driver”.

> [!sixty]
> 1. **Location stream.** Accept newer driver positions and expire old ones.
> 2. **Candidate search.** Find nearby available drivers before calculating arrival times.
> 3. **Reservation.** Change assignment state only if the driver is still available.
> 4. **Watch for this.** A stale GPS packet must never undo a reservation. Location freshness and trip ownership have different update rules.
> 5. **Try it.** Two riders observed driver D at version 7. Model one serial conditional update per claim.

## Roadmap

In this ride-hailing interview design, R1 and R2 see driver D on the map. Both receive the same pickup estimate. A location search was correct for both riders, yet only one can receive the car.

After this lecture you will be able to do four things.

- Filter stale positions.
- Rank pickup candidates.
- Claim a driver.
- Handle an expired offer.

> [!key] A spatial lookup proposes nearby drivers. A conditional reservation prevents two riders from claiming the same available driver.

## Full lessons and diagrams

- [Ride-Hailing Platform: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/12-ride-hailing-platform/README.md)
- [Location Tracking System Design: Live Maps, Geohash, 2M Writes/s](../../../system-design/22-interview-design-problems/32-location-tracking-system-design/README.md)
- [Lesson 12: Optimistic vs Pessimistic Locking — Version Checks, FOR UPDATE & Atomic Updates](../../../system-design/04-databases/12-optimistic-vs-pessimistic-locking/README.md)

## Two riders see the same driver

The driver app sends a position, sequence and observation time. Keep recent positions in a spatial index. Query nearby cells, remove stale drivers and rank candidates by travel time. A bridge can make a driver farther away in a straight line the quicker pickup. Treat every candidate as a suggestion until the assignment service commits.

![Only one conditional write can advance driver D from version 7.](images/case.svg)

*Only one conditional write can advance driver D from version 7.*

### By hand

| Action | Driver state | Version |
| --- | --- | --- |
| R1 reads | Available | 7 |
| R2 reads | Available | 7 |
| R1 claims | Reserved for R1 | 8 |
| R2 tries version 7 | Rejected | 8 |

What should R2 do after losing the race?

<details><summary>Check your reasoning</summary>

Remove D from that attempt, refresh candidates and try the next eligible driver until the request deadline. The first rider retains the reservation.

</details>

### How it works

Use a conditional update requiring the observed version and the available state. Record a reservation ID and deadline with the new version. Accept a driver response only for the current reservation. Maintain a separate uniqueness rule for the rider so two concurrent offers cannot both turn into trips.

### Run the example

Two riders observed driver D at version 7. Model one serial conditional update per claim.

````carousel

```python
version = 7
owner = None
for rider, expected in [("R1", 7), ("R2", 7)]:
    if owner is None and version == expected:
        owner = rider
        version += 1
    print(rider, "assigned" if owner == rider else "retry")
```

```text
R1 assigned
R2 retry
```

<!-- slide -->

```javascript
let version = 7, owner = null;
for (const [rider, expected] of [["R1", 7], ["R2", 7]]) {
  if (owner === null && version === expected) {
    owner = rider;
    version++;
  }
  console.log(rider, owner === rider ? "assigned" : "retry");
}
```

```text
R1 assigned
R2 retry
```

````

> [!pitfall] A stale GPS packet must never undo a reservation. Location freshness and trip ownership have different update rules.

## Practice

Why keep a version if the update already checks availability?

<details><summary>Reveal the answer</summary>

A driver can become reserved and then available again. A delayed request based on the earlier state should not win merely because the same label has returned.

</details>

## Project

Simulate one timeout, a second successful offer and a late acceptance of the first offer. Assert one active rider and one active trip per driver.

## Interview questions

> [!interview] What if the driver accepts after the reservation expires?
> Check reservation identity and the authoritative deadline. Return the existing trip if this is a retry of a committed acceptance. Otherwise reject the stale response and notify the driver.

## Quiz

- [Ride-Hailing Platform](/practice/quiz/sdp-ride-hailing-platform/)
- [Location Tracking System Design: Spatial Grids, H3 & Geofencing](/practice/quiz/sdp-location-tracking/)

## Glossary and cheat sheet

- **Location stream** — Accept newer driver positions and expire old ones.
- **Candidate search** — Find nearby available drivers before calculating arrival times.
- **Reservation** — Change assignment state only if the driver is still available.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Claim, Then Offer: The Driver Waterfall | Advanced | [Solve it now](/practice/code/driver-claim-waterfall/) |
| Order Store: Optimistic Version Check on Every Save | Advanced | [Solve it now](/practice/code/order38-optimistic-save/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Ride-Hailing Platform: Full System Design Mock Interview, All 9 Steps](../../../system-design/22-interview-design-problems/12-ride-hailing-platform/README.md).

## Next

Previous: [S3 and Quadtrees (Nearest Neighbours)](../13-s3-and-quadtrees/README.md) · Next: [Popular Interview Questions](../15-popular-interview-questions/README.md) · Track overview: [Track: High-Level Design](../README.md)
