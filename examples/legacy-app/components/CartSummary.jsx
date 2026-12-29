const React = require("react");
const { cartTotal } = require("../lib/cart");
const { formatPrice, pluralize } = require("../utils/format");

class CartSummary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { expanded: false };
    this.toggle = this.toggle.bind(this);
  }

  toggle() {
    this.setState((state) => ({ expanded: !state.expanded }));
  }

  render() {
    const { items } = this.props;

    return (
      <section>
        <button onClick={this.toggle}>
          {items.length} {pluralize(items.length, "item")}: {formatPrice(cartTotal(items))}
        </button>
        {this.state.expanded && (
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                {item.name} x {item.quantity}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }
}

module.exports = CartSummary;
