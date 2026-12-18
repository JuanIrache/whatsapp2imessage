// Run with osascript -l JavaScript. Contacts must be synced to this Mac.
function run() {
  var app = Application('Contacts');
  var people = app.people();
  var result = [];
  for (var i = 0; i < people.length; i++) {
    try {
      var person = people[i];
      var name = person.name();
      var phones = person.phones().map(function(phone) { return phone.value(); });
      if (name && phones.length) result.push({ name: name, phones: phones });
    } catch (error) {}
  }
  return JSON.stringify(result);
}
