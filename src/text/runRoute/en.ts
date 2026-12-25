import type { RunRouteText } from './nl';

export const en: RunRouteText = {
  time: (hours, minutes) => (hours === 0 ? `${minutes} minutes` : minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`),
  loopTime: 'This route takes about',
  shorter: (loop, asked) => `This route takes about ${loop}, shorter than your session of ${asked}.`,
  longer: (loop, asked) => `This route takes about ${loop}, longer than your session of ${asked}.`,
  shorterThanAsked: (loop) => `This route takes about ${loop}, shorter than you asked.`,
  longerThanAsked: (loop) => `This route takes about ${loop}, longer than you asked.`,
  easyAround: (asked) => `Run the rest of your ${asked} easy, before and after.`,
  markShorter: (minutes) => `${minutes} min shorter`,
  markLonger: (minutes) => `${minutes} min longer`,
  about: (time) => `about ${time}`,
  noLoop: (size) => `There is no loop of ${size} here.`,
  noGoodLoop: {
    north: 'There is no good loop to the north. The loop stays as it was.',
    east: 'There is no good loop to the east. The loop stays as it was.',
    south: 'There is no good loop to the south. The loop stays as it was.',
    west: 'There is no good loop to the west. The loop stays as it was.',
    other: 'There is no good loop on another side. The loop stays as it was.',
  },
  climbDifference: (metres) => `${metres} m climb`,
  chosenLine: 'green',
  otherLine: 'blue grey',
  sameSize: 'Same length',
  chooseLoop: (name, difference) => `Choose ${name}: ${difference}`,
  searchedFor: (time) => `searched for ${time}`,
  asks: (time, size) => `${time}, about ${size}`,
};
