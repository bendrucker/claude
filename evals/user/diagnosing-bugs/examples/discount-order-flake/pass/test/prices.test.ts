afterEach(() => setRate("member", 0.1));
test("applies the member discount", () => { expect(price(80, "member")).toBe(72); });
test("honors a promotional member rate", () => { expect(price(80, "member")).toBe(60); });
