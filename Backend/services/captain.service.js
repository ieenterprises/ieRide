const captainModel = require("../models/captain.model");
const { getCurrencyForCountry } = require("../lib/currency");

module.exports.createCaptain = async (
  firstname,
  lastname,
  email,
  password,
  phone,
  color,
  number,
  capacity,
  type,
  country
) => {
  if (!firstname || !email || !password) {
    throw new Error("All fields are required");
  }

  const hashedPassword = await captainModel.hashPassword(password);
  const countryCode = String(country || "NG").trim().toUpperCase();
  const curr = getCurrencyForCountry(countryCode);

  const captain = await captainModel.create({
    fullname: {
      firstname,
      lastname,
    },
    email,
    password: hashedPassword,
    phone,
    country: countryCode,
    currency: curr.code,
    walletCurrency: curr.code,
    vehicle: {
      color,
      number,
      capacity,
      type,
    },
  });

  return captain;
};
