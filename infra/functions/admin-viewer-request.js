// CloudFront Function (runtime cloudfront-js-2.0), viewer-request, admin distribution.
// Single-page app: any path whose last segment has no file extension is served /index.html,
// so deep links like /gallery/kaal work. Files (/assets/x.js, /config.json) pass through.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var last = uri.substring(uri.lastIndexOf('/') + 1);
  if (last.indexOf('.') === -1) request.uri = '/index.html';
  return request;
}
