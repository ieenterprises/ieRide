const userModel = require("../models/user.model");
const { getCurrencyForCountry } = require("../lib/currency");

module.exports.createUser = async (firstname, lastname, email, password, phone, country) => {
  if (!firstname || !email || !password || !phone) {
    throw new Error("All fields are required");
  }

  const hashedPassword = await userModel.hashPassword(password);
  const countryCode = String(country || "NG").trim().toUpperCase();
  const curr = getCurrencyForCountry(countryCode);

  const user = await userModel.create({
    fullname: {
      firstname,
      lastname,
    },
    email,
    password: hashedPassword,
    phone,
    country: countryCode,
    currency: curr.code,
  });

  return user;
};
