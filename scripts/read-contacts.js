// Run with osascript -l JavaScript. Contacts must be synced to this Mac.
function run() {
  var app = Application('Contacts');
  var people = app.people();
  var contacts = [];
  var stats = { people: people.length, unreadable: 0, withoutName: 0, withoutPhones: 0 };
  for (var i = 0; i < people.length; i++) {
    try {
      var person = people[i];
      var name = '';
      try { name = person.name(); } catch (error) {}
      if (!name) {
        var first = '', last = '', organization = '';
        try { first = person.firstName() || ''; } catch (error) {}
        try { last = person.lastName() || ''; } catch (error) {}
        try { organization = person.organization() || ''; } catch (error) {}
        name = (first + ' ' + last).trim() || organization;
      }
      var phones = person.phones().map(function(phone) { return String(phone.value()); });
      if (!name) stats.withoutName++;
      if (!phones.length) stats.withoutPhones++;
      if (name && phones.length) contacts.push({ name: name, phones: phones });
    } catch (error) { stats.unreadable++; }
  }
  return JSON.stringify({ contacts: contacts, stats: stats });
}
