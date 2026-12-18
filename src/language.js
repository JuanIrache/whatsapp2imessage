const languages = {
  en: { says: 'says', link: 'link to', image: 'sent an image', sticker: 'sent a sticker', voice: 'sent a voice memo',
    audio: 'sent an audio file', video: 'sent a video', document: 'sent a document',
    contact: 'shared a contact', location: 'shared a location' },
  es: { says: 'dice', link: 'enlace a', image: 'envió una imagen', sticker: 'envió un sticker', voice: 'envió una nota de voz',
    audio: 'envió un archivo de audio', video: 'envió un vídeo', document: 'envió un documento',
    contact: 'compartió un contacto', location: 'compartió una ubicación' },
  fr: { says: 'dit', link: 'lien vers', image: 'a envoyé une image', sticker: 'a envoyé un autocollant', voice: 'a envoyé un message vocal',
    audio: 'a envoyé un fichier audio', video: 'a envoyé une vidéo', document: 'a envoyé un document',
    contact: 'a partagé un contact', location: 'a partagé une position' },
  de: { says: 'sagt', link: 'Link zu', image: 'hat ein Bild gesendet', sticker: 'hat einen Sticker gesendet', voice: 'hat eine Sprachnachricht gesendet',
    audio: 'hat eine Audiodatei gesendet', video: 'hat ein Video gesendet', document: 'hat ein Dokument gesendet',
    contact: 'hat einen Kontakt geteilt', location: 'hat einen Standort geteilt' },
  it: { says: 'dice', link: 'link a', image: 'ha inviato un’immagine', sticker: 'ha inviato uno sticker', voice: 'ha inviato un messaggio vocale',
    audio: 'ha inviato un file audio', video: 'ha inviato un video', document: 'ha inviato un documento',
    contact: 'ha condiviso un contatto', location: 'ha condiviso una posizione' },
  pt: { says: 'diz', link: 'ligação para', image: 'enviou uma imagem', sticker: 'enviou um sticker', voice: 'enviou uma mensagem de voz',
    audio: 'enviou um ficheiro de áudio', video: 'enviou um vídeo', document: 'enviou um documento',
    contact: 'partilhou um contacto', location: 'partilhou uma localização' },
  nl: { says: 'zegt', link: 'link naar', image: 'heeft een afbeelding gestuurd', sticker: 'heeft een sticker gestuurd',
    voice: 'heeft een spraakbericht gestuurd', audio: 'heeft een audiobestand gestuurd', video: 'heeft een video gestuurd',
    document: 'heeft een document gestuurd', contact: 'heeft een contact gedeeld', location: 'heeft een locatie gedeeld' },
  ca: { says: 'diu', link: 'enllaç a', image: 'ha enviat una imatge', sticker: 'ha enviat un adhesiu', voice: 'ha enviat una nota de veu',
    audio: 'ha enviat un fitxer d’àudio', video: 'ha enviat un vídeo', document: 'ha enviat un document',
    contact: 'ha compartit un contacte', location: 'ha compartit una ubicació' }
};

export function languageCode(value = 'en') {
  const code = String(value).trim().toLowerCase().split(/[-_]/)[0];
  if (!Object.hasOwn(languages, code)) throw new Error('Unsupported MESSAGE_LANGUAGE. Use ' + Object.keys(languages).join(', '));
  return code;
}

export function phrases(code = 'en') {
  return languages[languageCode(code)];
}
