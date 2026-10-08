// CloudFront Function (runtime cloudfront-js-2.0), viewer-request, public site distribution.
// The CANONICAL_HOST placeholder is replaced at synth time with the apex domain ('' while no domain is set).
//  - www.<apex> and *.cloudfront.net → 301 to https://<apex> (only when a domain is enabled)
//  - /agni /chandra /kaal /events /contact (optional trailing slash) → /<route>/index.html
//  - everything else passes through untouched
var CANONICAL_HOST = '__CANONICAL_HOST__';
var ROUTE = /^\/(agni|chandra|kaal|events|contact)\/?$/;

// Query values arrive as the viewer sent them (still URL-encoded), so they are joined, not re-encoded.
function serializeQuery(querystring) {
  var parts = [];
  for (var key in querystring) {
    var param = querystring[key];
    var values = param.multiValue && param.multiValue.length ? param.multiValue : [param];
    for (var i = 0; i < values.length; i++) {
      var value = values[i].value;
      parts.push(value === '' || value === undefined ? key : key + '=' + value);
    }
  }
  return parts.length ? '?' + parts.join('&') : '';
}

function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value.toLowerCase() : '';

  if (CANONICAL_HOST && host !== CANONICAL_HOST) {
    var isWww = host === 'www.' + CANONICAL_HOST;
    var isCloudFront = /\.cloudfront\.net$/.test(host);
    if (isWww || isCloudFront) {
      return {
        statusCode: 301,
        statusDescription: 'Moved Permanently',
        headers: {
          location: {
            value: 'https://' + CANONICAL_HOST + request.uri + serializeQuery(request.querystring),
          },
          'cache-control': { value: 'public, max-age=3600' },
        },
      };
    }
  }

  var match = ROUTE.exec(request.uri);
  if (match) request.uri = '/' + match[1] + '/index.html';
  return request;
}
