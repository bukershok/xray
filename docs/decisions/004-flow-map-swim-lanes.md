# 004: The flow map is swim lanes, not a graph

The flow map draws one column per site and one row per step, with an arrow from the site that
started the step to the site that answered. It is plain CSS grid; there is no graph library.

Why: a login is a sequence, so time going down is the shape people already know from sequence
diagrams. A free graph layout puts the same steps in a new place each time and needs a large
dependency. Rows also line up with the story, so the same step is easy to find in both.

What we give up: very long sessions make a tall map. Repeats of a loop are hidden, and the
loop is shown once with a line saying how many times it ran.
