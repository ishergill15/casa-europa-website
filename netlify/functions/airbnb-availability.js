// Casa Europa — Airbnb availability (Netlify Function)
//
// Reads the private Airbnb Export Calendar (iCal) link and returns the
// booked date ranges as JSON for the website calendar. The iCal link is
// private: it lives only in the Netlify environment variable
// AIRBNB_ICAL_URL and is never sent to the browser.
//
// Setup once the site is connected:
//   1. In Airbnb: Listing > Availability > Connect calendars >
//      Export calendar — copy the link.
//   2. In Netlify: Site settings > Environment variables — add
//      AIRBNB_ICAL_URL with that link as the value.
//   3. Put this file at netlify/functions/airbnb-availability.js in the
//      casaeuropa repository. Netlify deploys it automatically.
//   The calendar snippet then reads /.netlify/functions/airbnb-availability
//
// Note: Airbnb iCal sync can lag 15-30 minutes, sometimes longer. The
// manual confirmation step (check Airbnb, block dates, then confirm)
// remains the safeguard against double-booking.

exports.handler = async function () {
  var url = process.env.AIRBNB_ICAL_URL;
  if (!url) {
    return json(500, { error: "AIRBNB_ICAL_URL is not set" });
  }

  var res;
  try {
    res = await fetch(url, { headers: { "User-Agent": "casaeuropa.in availability" } });
  } catch (e) {
    return json(502, { error: "Could not reach Airbnb calendar" });
  }
  if (!res.ok) {
    return json(502, { error: "Airbnb calendar returned " + res.status });
  }

  var text = await res.text();
  var booked = parseICal(text);
  return json(200, { booked: booked, updated: new Date().toISOString() });
};

function json(status, body) {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json",
      // Cache at the edge for 15 minutes to match Airbnb's sync lag.
      "Cache-Control": "public, max-age=900"
    },
    body: JSON.stringify(body)
  };
}

// Minimal iCal parser: pulls DTSTART/DTEND from each VEVENT.
// Handles DATE values (20261224) and DATE-TIME values (20261224T120000Z).
function parseICal(text) {
  var events = [];
  var blocks = text.split("BEGIN:VEVENT").slice(1);
  for (var i = 0; i < blocks.length; i++) {
    var block = blocks[i].split("END:VEVENT")[0];
    var start = matchDate(block, "DTSTART");
    var end = matchDate(block, "DTEND");
    if (start && end) events.push({ start: start, end: end });
  }
  events.sort(function (a, b) { return a.start < b.start ? -1 : 1; });
  return events;
}

function matchDate(block, name) {
  var re = new RegExp("^" + name + "(?:;[^:\\r\\n]*)?:(\\d{8})(?:T\\d{6}Z?)?", "m");
  var m = block.match(re);
  if (!m) return null;
  var v = m[1];
  return v.slice(0, 4) + "-" + v.slice(4, 6) + "-" + v.slice(6, 8);
}
