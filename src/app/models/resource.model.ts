import {ResourceDto, TrackCount} from "../data-structures/business.data.structures";

export class Resource {
  private static currentId = 0;

  private id: number;
  private capacity: number;
  private trackCount: TrackCount | undefined;

  constructor(
    {id, capacity, trackCount}: ResourceDto = {
      id: Resource.incrementId(),
      capacity: 2,
    },
  ) {
    if (trackCount !== undefined && trackCount !== 1 && trackCount !== 2 && trackCount !== 4) {
      throw new Error(`Invalid track count for resource ${id}: ${trackCount}`);
    }
    this.id = id;
    this.capacity = capacity;
    this.trackCount = trackCount;

    if (Resource.currentId < this.id) {
      Resource.currentId = this.id;
    }
  }

  private static incrementId(): number {
    return ++Resource.currentId;
  }

  getId(): number {
    return this.id;
  }

  getCapacity(): number {
    return this.capacity;
  }

  setCapacity(capacity: number) {
    this.capacity = capacity;
  }

  getTrackCount(): TrackCount | undefined {
    return this.trackCount;
  }

  setTrackCount(trackCount: TrackCount) {
    if (trackCount !== 1 && trackCount !== 2 && trackCount !== 4) {
      throw new Error(`Invalid track count for resource ${this.id}: ${trackCount}`);
    }
    this.trackCount = trackCount;
  }

  getDto(): ResourceDto {
    return {
      id: this.id,
      capacity: this.capacity,
      ...(this.trackCount === undefined ? {} : {trackCount: this.trackCount}),
    };
  }
}
