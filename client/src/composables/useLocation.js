import { ref } from 'vue';

const KEY = 'iboxavail:location';
const DEFAULT = { label: 'Jakarta', lat: -6.2088, lng: 106.8456, source: 'city' };

function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (v && Number.isFinite(v.lat) && Number.isFinite(v.lng)) return v;
  } catch {}
  return DEFAULT;
}

const location = ref(read());
const locating = ref(false);
const locationError = ref(null);

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(location.value));
  } catch {}
}

/** Where "nearby branches" is measured from: a picked city or the device's own position. */
export function useLocation() {
  function setCity(city) {
    location.value = { label: city.name, lat: city.lat, lng: city.lng, source: 'city' };
    locationError.value = null;
    persist();
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) {
      locationError.value = 'This browser cannot share a location.';
      return;
    }
    locating.value = true;
    locationError.value = null;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        location.value = {
          label: 'My location',
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          source: 'device',
        };
        locating.value = false;
        persist();
      },
      (err) => {
        locationError.value = err.code === err.PERMISSION_DENIED ? 'Location permission denied.' : 'Could not get your location.';
        locating.value = false;
      },
      { timeout: 10000, maximumAge: 300000 },
    );
  }

  return { location, locating, locationError, setCity, useDeviceLocation };
}
