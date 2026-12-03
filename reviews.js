(function () {
  function allReviews() { return window.__REVIEWS || []; }

  function productReviews(productId) {
    return allReviews().filter(function (r) { return r.productId === productId; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
  }

  window.__reviews = { all: allReviews, productReviews: productReviews };
})();
