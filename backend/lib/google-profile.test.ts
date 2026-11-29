import { describe, expect, it } from "vitest";
import { namesFromGoogle } from "./google-profile";

describe("namesFromGoogle", () => {
  it("uses Google's first and last name", () => {
    expect(namesFromGoogle({ given_name: "Amaka", family_name: "Okafor", name: "Amaka Okafor" }))
      .toEqual({ firstName: "Amaka", lastName: "Okafor" });
  });
  it("splits the full name when the parts are missing", () => {
    expect(namesFromGoogle({ name: "Chidi  Emeka Obi" })).toEqual({ firstName: "Chidi", lastName: "Emeka Obi" });
    expect(namesFromGoogle({ name: "Tobi" })).toEqual({ firstName: "Tobi", lastName: "" });
  });
  it("gives nothing when Google sent no name", () => {
    expect(namesFromGoogle({ email: "x@gmail.com" })).toBeNull();
    expect(namesFromGoogle(null)).toBeNull();
  });
  it("keeps names within the column size", () => {
    expect(namesFromGoogle({ given_name: "a".repeat(150) })?.firstName).toHaveLength(100);
  });
});
