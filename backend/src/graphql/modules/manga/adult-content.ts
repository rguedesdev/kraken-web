const EROTICA_GENRE = /^Erotica$/i;
const ADULT_CONTENT_MATCH = [
  { isAdult: true },
  { genders: { $regex: EROTICA_GENRE } },
];

function adultContentFilter(showAdultContent: boolean): Record<string, unknown> {
  if (showAdultContent) return {};

  return {
    $nor: ADULT_CONTENT_MATCH,
  };
}

function adultContentMatch(): Record<string, unknown> {
  return { $or: ADULT_CONTENT_MATCH };
}

export { adultContentFilter, adultContentMatch };
