import { createContext } from 'svelte';
import type { MapView } from '#lib/map/view.ts';
/** Access to the map on screen, for "show this place" buttons. */
export const [getMapView, setMapView] = createContext<() => MapView | null>();
