const mapService = require("../services/map.service");
const { getCurrencyForCountry } = require("../lib/currency");
const { validationResult } = require("express-validator");

module.exports.getCoordinates = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { address } = req.query;

  try {
    const coordinates = await mapService.getAddressCoordinate(address);
    res.status(200).json(coordinates);
  } catch (error) {
    res.status(404).json({ message: "Coordinates not found", error: error });
  }
};

module.exports.getDistanceTime = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { origin, destination } = req.query;

    const distanceTime = await mapService.getDistanceTime(origin, destination);

    res.status(200).json(distanceTime);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Internal server error" });
  }
};

module.exports.getRoute = async (req, res) => {
  const { pickup, destination, pickupLat, pickupLng } = req.query;
  if (!pickup || !destination) {
    return res.status(400).json({ message: "Pickup and destination are required" });
  }
  try {
    const route = await mapService.getRouteGeometry(pickup, destination, {
      pickupLat,
      pickupLng,
    });
    res.status(200).json(route);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to fetch route geometry" });
  }
};

module.exports.getCurrency = async (req, res) => {
  const { lat, lng } = req.query;
  try {
    const countryCode =
      lat && lng ? await mapService.getReverseCountryCode(lat, lng) : "";
    const geo = lat && lng ? await mapService.getReverseGeocode(lat, lng).catch(() => null) : null;
    const currency = getCurrencyForCountry(geo?.countryCode || countryCode);
    res.status(200).json({
      countryCode: geo?.countryCode || countryCode,
      state: geo?.state || "",
      city: geo?.city || "",
      currency,
    });
  } catch (err) {
    res.status(200).json({ countryCode: "", currency: getCurrencyForCountry("") });
  }
};

module.exports.reverseGeocode = async (req, res) => {
  const { lat, lng } = req.query;
  if (!lat || !lng) {
    return res.status(400).json({ message: "lat and lng are required" });
  }
  try {
    const data = await mapService.getReverseGeocode(lat, lng);
    res.status(200).json({
      ...data,
      currency: getCurrencyForCountry(data.countryCode),
    });
  } catch (err) {
    res.status(500).json({ message: "Unable to resolve current address" });
  }
};

module.exports.getAutoCompleteSuggestions = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { input, lat, lng, countryCode, state, city } = req.query;

    const suggestions = await mapService.getAutoCompleteSuggestions(input, {
      lat,
      lng,
      countryCode,
      state,
      city,
    });

    res.status(200).json(suggestions);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Internal server error" });
  }
};

module.exports.getRoute = async (req, res) => {
  const { pickup, destination, pickupLat, pickupLng } = req.query;
  if (!pickup || !destination) {
    return res.status(400).json({ message: "Pickup and destination are required" });
  }
  try {
    const route = await mapService.getRouteGeometry(pickup, destination, {
      pickupLat,
      pickupLng,
    });
    res.status(200).json(route);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Unable to fetch route geometry" });
  }
};

module.exports.getCurrency = async (req, res) => {
  const { lat, lng } = req.query;
  try {
    const countryCode =
      lat && lng ? await mapService.getReverseCountryCode(lat, lng) : "";
    const geo = lat && lng ? await mapService.getReverseGeocode(lat, lng).catch(() => null) : null;
    const currency = getCurrencyForCountry(geo?.countryCode || countryCode);
    res.status(200).json({
      countryCode: geo?.countryCode || countryCode,
      state: geo?.state || "",
      city: geo?.city || "",
      currency,
    });
  } catch (err) {
    res.status(200).json({ countryCode: "", currency: getCurrencyForCountry("") });
  }
};

module.exports.reverseGeocode = async (req, res) => {
  const { lat, lng } = req.query;
  if (!lat || !lng) {
    return res.status(400).json({ message: "lat and lng are required" });
  }
  try {
    const data = await mapService.getReverseGeocode(lat, lng);
    res.status(200).json({
      ...data,
      currency: getCurrencyForCountry(data.countryCode),
    });
  } catch (err) {
    res.status(500).json({ message: "Unable to resolve current address" });
  }
};
