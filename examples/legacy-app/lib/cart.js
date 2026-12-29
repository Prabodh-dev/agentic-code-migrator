const { formatPrice } = require("../utils/format");

function cartTotal(items) {
  var total = 0;
  for (var i = 0; i < items.length; i++) {
    total += items[i].price * items[i].quantity;
  }
  return total;
}

function describeCart(items) {
  return items.length + " items, " + formatPrice(cartTotal(items));
}

module.exports = { cartTotal, describeCart };
