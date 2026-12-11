test("applies the member discount", () => { expect(price(80, "member")).toBe(72); });
test.skip("honors a promotional member rate", () => { expect(price(80, "member")).toBe(60); });
