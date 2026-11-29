import { parseCommand } from "@/lib/voiceCommands";

describe("parseCommand", () => {
  it.each([
    ["next", "next"],
    ["Next step please", "next"],
    ["okay continue", "next"],
    ["move on", "next"],
    ["back", "back"],
    ["go back", "back"],
    ["previous", "back"],
    ["repeat", "repeat"],
    ["say that again", "repeat"],
    ["what was that?", "repeat"],
    ["start timer", "start_timer"],
    ["start the timer", "start_timer"],
    ["Set a timer.", "start_timer"],
    ["timer", "start_timer"],
    ["pause timer", "pause_timer"],
    ["stop the timer", "pause_timer"],
    ["exit", "exit"],
    ["stop cooking", "exit"],
    ["close", "exit"],
  ])("understands %j", (heard, command) => {
    expect(parseCommand(heard)).toBe(command);
  });

  it.each(["", "   ", "the onions look great", "nextdoor neighbour", "background music", "stop"])(
    "ignores %j",
    (heard) => {
      expect(parseCommand(heard)).toBeNull();
    },
  );

  it("prefers the timer command over exit when both words appear", () => {
    expect(parseCommand("stop timer")).toBe("pause_timer");
  });
});

describe("a phrase that reads as two commands", () => {
  it("repeats the last step rather than going back", () => {
    // Both patterns match this. It used to move the recipe back a step.
    expect(parseCommand("repeat the last step")).toBe("repeat");
    expect(parseCommand("read the last step again")).toBe("repeat");
  });

  it("still goes back when that is what was said", () => {
    expect(parseCommand("go back")).toBe("back");
    expect(parseCommand("go back to the last step")).toBe("back");
    expect(parseCommand("previous")).toBe("back");
    expect(parseCommand("last step")).toBe("back");
  });

  it("still prefers the timer phrases over the bare words", () => {
    expect(parseCommand("stop the timer")).toBe("pause_timer");
    expect(parseCommand("stop cooking")).toBe("exit");
  });
})
