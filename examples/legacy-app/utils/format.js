exports.formatPrice = function (cents) {
  return "$" + (cents / 100).toFixed(2);
};

exports.pluralize = function (count, word) {
  return count === 1 ? word : word + "s";
};
