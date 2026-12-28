document.addEventListener("DOMContentLoaded", async () => {
    const STORAGE_KEY = "birdle_state";

    const CATEGORIES = [
        "habitat", "food", "size", "weight",
        "nesting", "behavior", "conservation",
        "order", "family"
    ];

    const HINTS = ["sound", "scientific", "alternate", "main"];

    const WATER_HABITATS = [
        "Lakes and Ponds", "Oceans", "Rivers and Streams",
        "Marshes", "Shorelines"
    ];

    const PLANT_HABITATS = [
        "Open Woodlands", "Grasslands", "Scrub", "Forests"
    ];

    const INSECT_FOODS = [
        "Insects", "Aquatic invertebrates"
    ];

    const MEAT_FOODS = [
        "Birds", "Mammals", "Small Animals"
    ];

    const PLANT_FOODS = [
        "Seeds", "Plants", "Fruit"
    ];

    const CONSERVATION_RANK = [
        "Least Concern",
        "Low Concern",
        "Watch List",
        "Common Bird in Steep Decline",
        "Near Threatened",
        "Tipping Point Yellow Alert",
        "Vulnerable",
        "Tipping Point Orange Alert",
        "Endangered",
        "Tipping Point Red Alert",
        "Critically Endangered"
    ];

    const input = document.getElementById("bird-search");
    const dropdown = document.getElementById("search-dropdown");
    const guessList = document.getElementById("guess-list");
    const newGameButton = document.getElementById("new-game");

    const hintProgress = document.getElementById("hint-progress");
    const hintButtons = document.querySelectorAll(".hint-tile");

    const modal = document.getElementById("hint-modal");
    const modalTitle = document.getElementById("modal-title");
    const modalBody = document.getElementById("modal-body");
    const modalClose = document.getElementById("modal-close");
    const modalBackdrop = modal.querySelector(".modal-backdrop");

    let birds = [];
    let target = null;
    let guesses = [];
    let hintsUnlocked = 0;
    let gameWon = false;
    let activeOptions = [];
    let activeIndex = -1;

    // DATA LOADING

    async function initialize() {
        try {
            const response = await fetch("data/data.json");

            if (!response.ok) {
                throw new Error(
                    `Unable to load data.json (HTTP ${response.status}).`
                );
            }

            const data = await response.json();

            birds = Array.isArray(data) ? data : [data];

            birds = birds.filter(
                bird =>
                    bird &&
                    typeof bird.species_name === "string" &&
                    bird.species_name.trim()
            );

            if (!birds.length) {
                throw new Error("No valid bird entries were found.");
            }

            restoreGame();

            if (!target) {
                startNewGame();
            } else {
                renderGame();
            }

            newGameButton.disabled = false;

        } catch (error) {
            console.error("Birdle initialization error:", error);

            input.disabled = true;
            input.placeholder = "Unable to load bird database";
            hintProgress.textContent = error.message;
            newGameButton.disabled = true;
        }
    }

    // SAVE AND RESTORE

    function saveGame() {
        if (!target) return;

        const state = {
            target: target.species_name,
            guesses: guesses.map(bird => bird.species_name),
            hintsUnlocked,
            gameWon
        };

        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(state)
        );
    }

    function restoreGame() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) return;

            const state = JSON.parse(saved);

            target = birds.find(
                bird => bird.species_name === state.target
            );

            if (!target) return;

            guesses = (state.guesses || [])
                .map(name =>
                    birds.find(bird => bird.species_name === name)
                )
                .filter(Boolean);

            hintsUnlocked = Math.min(
                HINTS.length,
                Math.max(0, Number(state.hintsUnlocked) || 0)
            );

            gameWon = Boolean(state.gameWon);

        } catch (error) {
            console.warn("Could not restore Birdle:", error);
            target = null;
        }
    }

    // NEW GAME

    function startNewGame() {
        if (!birds.length) return;

        closeModal();
        closeDropdown();

        const previous = target?.species_name;

        let candidates = birds.filter(
            bird => bird.species_name !== previous
        );

        if (!candidates.length) candidates = birds;

        target = candidates[
            Math.floor(Math.random() * candidates.length)
        ];

        guesses = [];
        hintsUnlocked = 0;
        gameWon = false;

        saveGame();
        renderGame();

        input.value = "";
        input.disabled = false;
        input.placeholder = "Search for a bird...";
    }


// GENERAL HELPERS

function normalize(value) {
    return String(value ?? "").trim().toLowerCase();
}

function same(a, b) {
    return normalize(a) === normalize(b);
}

function valid(value) {
    return value !== null &&
        value !== undefined &&
        String(value).trim() !== "" &&
        normalize(value) !== "not evaluated";
}

function getImages(bird) {
    return bird.images || {};
}

function getImage(bird, key) {
    return getImages(bird)?.[key]?.url || "";
}

function getCaption(bird, key) {
    return getImages(bird)?.[key]?.caption || "";
}

// SIZE AND WEIGHT

function getMeasurementObject(bird) {
    const size = bird.size || {};

    if (size.both_sexes) return size.both_sexes;
    if (size.male) return size.male;

    return null;
}

function calculateMidpoint(value) {
    const numbers = value.match(/[0-9]+(?:\.[0-9]+)?/g);

    if (!numbers || !numbers.length) return null;

    const parsed = numbers.map(Number);

    if (parsed.length >= 2) {
        return Math.round((parsed[0] + parsed[1]) / 2);
    }

    return Math.round(parsed[0]);
}

function parseMeasurement(value, unit) {
    if (!value || typeof value !== "string") return null;

    const escapedUnit = unit.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );

    const metricRegex = new RegExp(
        `\\(([^)]*?)\\b${escapedUnit}\\s*\\)`,
        "i"
    );

    const metricMatch = value.match(metricRegex);

    if (metricMatch) {
        return calculateMidpoint(metricMatch[1]);
    }

    const directRegex = new RegExp(
        `([0-9,.]+(?:\\s*-\\s*[0-9,.]+)?)\\s*${escapedUnit}`,
        "i"
    );

    const directMatch = value.match(directRegex);

    if (directMatch) {
        return calculateMidpoint(directMatch[1]);
    }

    return null;
}

function getLength(bird) {
    const measurements = getMeasurementObject(bird);
    if (!measurements) return null;

    return parseMeasurement(measurements.length, "cm");
}

function getWeight(bird) {
    const measurements = getMeasurementObject(bird);
    if (!measurements) return null;

    return parseMeasurement(measurements.weight, "g");
}

// CONSERVATION

function getConservationRank(value) {
    if (!valid(value)) return null;

    const index = CONSERVATION_RANK.findIndex(
        item => same(item, value)
    );

    return index === -1 ? null : index;
}

// CATEGORICAL COMPARISON

function compareCategorical(guess, answer, category) {
    if (!valid(guess) || !valid(answer)) {
        return {
            status: "na",
            icon: "",
            text: "N/A"
        };
    }

    if (same(guess, answer)) {
        return {
            status: "correct",
            icon: "",
            text: guess
        };
    }

    if (category === "habitat") {
        const waterGuess = WATER_HABITATS.some(
            item => same(item, guess)
        );

        const waterAnswer = WATER_HABITATS.some(
            item => same(item, answer)
        );

        if (waterGuess && waterAnswer) {
            return {
                status: "partial",
                icon: "water",
                text: guess
            };
        }

        const plantGuess = PLANT_HABITATS.some(
            item => same(item, guess)
        );

        const plantAnswer = PLANT_HABITATS.some(
            item => same(item, answer)
        );

        if (plantGuess && plantAnswer) {
            return {
                status: "partial",
                icon: "plant",
                text: guess
            };
        }
    }

    if (category === "food") {
        if (same(answer, "Omnivore")) {
            return {
                status: "partial",
                icon: "omnivore",
                text: guess
            };
        }

        const groups = [
            { items: INSECT_FOODS, icon: "bug" },
            { items: MEAT_FOODS, icon: "meat" },
            { items: PLANT_FOODS, icon: "food-plant" }
        ];

        for (const group of groups) {
            const guessInGroup = group.items.some(
                item => same(item, guess)
            );

            const answerInGroup = group.items.some(
                item => same(item, answer)
            );

            if (guessInGroup && answerInGroup) {
                return {
                    status: "partial",
                    icon: group.icon,
                    text: guess
                };
            }
        }
    }

    return {
        status: "wrong",
        icon: "",
        text: guess
    };
}

// LINEAR COMPARISON

function compareLinear(guessValue, answerValue) {
    if (guessValue === null || answerValue === null) {
        return {
            status: "na",
            icon: "",
            text: "N/A"
        };
    }

    if (guessValue === answerValue) {
        return {
            status: "correct",
            icon: "",
            text: `${guessValue.toLocaleString()}`
        };
    }

    return {
        status: "partial",
        icon: guessValue < answerValue ? "higher" : "lower",
        text: `${guessValue.toLocaleString()}`
    };
}

function compareConservation(guess, answer) {
    const guessRank = getConservationRank(guess);
    const answerRank = getConservationRank(answer);

    if (guessRank === null || answerRank === null) {
        return {
            status: "na",
            icon: "",
            text: "N/A"
        };
    }

    if (guessRank === answerRank) {
        return {
            status: "correct",
            icon: "",
            text: guess
        };
    }

    return {
        status: "partial",
        icon: guessRank > answerRank ? "higher" : "lower",
        text: guess
    };
}

// TRAIT DISPATCHER

function compareTrait(guessBird, targetBird, category) {
    switch (category) {
        case "habitat":
            return compareCategorical(
                guessBird.habitat,
                targetBird.habitat,
                category
            );

        case "food":
            return compareCategorical(
                guessBird.food,
                targetBird.food,
                category
            );

        case "size":
            return compareLinear(
                getLength(guessBird),
                getLength(targetBird)
            );

        case "weight":
            return compareLinear(
                getWeight(guessBird),
                getWeight(targetBird)
            );

        case "nesting":
            return compareCategorical(
                guessBird.nesting,
                targetBird.nesting,
                category
            );

        case "behavior":
            return compareCategorical(
                guessBird.behavior,
                targetBird.behavior,
                category
            );

        case "conservation":
            return compareConservation(
                guessBird.conservation,
                targetBird.conservation
            );

        case "order":
            return compareCategorical(
                guessBird.order,
                targetBird.order,
                category
            );

        case "family":
            return compareCategorical(
                guessBird.family,
                targetBird.family,
                category
            );

        default:
            return {
                status: "na",
                icon: "",
                text: "N/A"
            };
    }
}


// GUESS RENDERING

function renderGuess(bird, animate = false) {
    const row = document.createElement("div");
    row.className = animate
        ? "guess-row guess-animate"
        : "guess-row";

    const birdCell = document.createElement("div");
    birdCell.className = "guess-bird";

    const image = getImage(bird, "image_2") ||
        getImage(bird, "image_1");

    if (image) {
        const img = document.createElement("img");
        img.src = image;
        img.alt = bird.species_name;
        img.loading = "lazy";

        img.onerror = () => {
            img.style.display = "none";
        };

        birdCell.appendChild(img);
    }

    const name = document.createElement("div");
    name.className = "guess-bird-name";
    name.textContent = bird.species_name;

    birdCell.appendChild(name);
    row.appendChild(birdCell);

    CATEGORIES.forEach(category => {
        const result = compareTrait(bird, target, category);
        if (category === "size" && result.status !== "na") {
            result.text += " cm";
        }

        if (category === "weight" && result.status !== "na") {
            result.text += " g";
        }

        const tile = document.createElement("div");
        tile.className = `guess-tile ${result.status}`;

        if (result.icon) {
            tile.classList.add(result.icon);
        }

        const text = document.createElement("span");
        text.textContent = result.text;

        tile.appendChild(text);
        tile.title = `${category}: ${result.text}`;

        row.appendChild(tile);
    });

    return row;
}

function renderGame() {
    guessList.innerHTML = "";

    [...guesses].reverse().forEach((bird, index) => {
        guessList.appendChild(renderGuess(bird, index === 0));
    });

    renderHints();

    input.disabled = gameWon;

    if (gameWon) {
        input.value = "";
        input.placeholder = "Bird correctly identified!";
    } else {
        input.placeholder = "Search for a bird...";
    }
}

// GUESS SUBMISSION

function submitGuess(bird) {
    if (gameWon || !bird) return;

    const alreadyGuessed = guesses.some(
        item => item.species_name === bird.species_name
    );

    if (alreadyGuessed) return;

    guesses.push(bird);

    if (same(bird.species_name, target.species_name)) {
        gameWon = true;
    } else {
        const incorrectCount = guesses.filter(
            item => !same(
                item.species_name,
                target.species_name
            )
        ).length;

        hintsUnlocked = Math.min(
            HINTS.length,
            Math.max(0, incorrectCount - 2)
        );
    }

    saveGame();
    renderGame();

    input.value = "";
    closeDropdown();
}

// AUTOCOMPLETE

function normalize(str) {
    return str
        .toLowerCase()
        .replace(/[-–—]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function searchBirds(query) {
    const queryWords = normalize(query).split(' ').filter(Boolean);

    if (!queryWords.length) return [];

    return birds
        .map(bird => {
            const name = normalize(bird.species_name);
            const nameWords = name.split(' ');

            let matchedWords = 0;
            let consecutiveMatches = 0;

            for (const word of queryWords) {
                if (nameWords.some(nameWord => nameWord.startsWith(word))) {
                    matchedWords++;
                }
            }

            // Prioritize matches where words appear in sequence
            for (let i = 0; i <= nameWords.length - queryWords.length; i++) {
                const sequenceMatches = queryWords.every(
                    (word, j) => nameWords[i + j].startsWith(word)
                );

                if (sequenceMatches) {
                    consecutiveMatches = queryWords.length;
                    break;
                }
            }

            return {
                bird,
                score: matchedWords * 10 + consecutiveMatches * 5
            };
        })
        .filter(result => result.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(result => result.bird);
}

function updateDropdown() {
    const query = input.value.trim();

    dropdown.innerHTML = "";
    activeOptions = [];
    activeIndex = -1;

    if (!query || gameWon) {
        closeDropdown();
        return;
    }

    const results = searchBirds(query);

    if (!results.length) {
        const empty = document.createElement("div");
        empty.className = "search-empty";
        empty.textContent = "No matching birds";

        dropdown.appendChild(empty);
        openDropdown();
        return;
    }

    activeOptions = results.slice(0, 100);

    activeOptions.forEach(bird => {
        const option = document.createElement("button");

        option.type = "button";
        option.className = "search-option";
        option.textContent = bird.species_name;
        option.setAttribute("role", "option");

        option.addEventListener("click", () => {
            submitGuess(bird);
        });

        dropdown.appendChild(option);
    });

    openDropdown();
    fitDropdown();
}

function openDropdown() {
    dropdown.hidden = false;
}

function closeDropdown() {
    dropdown.hidden = true;
    activeOptions = [];
    activeIndex = -1;
}

function fitDropdown() {
    const rect = dropdown.getBoundingClientRect();

    const spaceBelow = Math.max(
        0,
        window.innerHeight - rect.top - 12
    );

    dropdown.style.maxHeight =
        `${Math.min(280, spaceBelow)}px`;
}

function highlightOption(index) {
    const options = dropdown.querySelectorAll(".search-option");

    options.forEach(option => {
        option.classList.remove("active");
    });

    if (index >= 0 && index < options.length) {
        options[index].classList.add("active");

        options[index].scrollIntoView({
            block: "nearest"
        });
    }
}

input.addEventListener("input", updateDropdown);

input.addEventListener("keydown", event => {
    const options = dropdown.querySelectorAll(".search-option");

    if (event.key === "ArrowDown" && options.length) {
        event.preventDefault();

        activeIndex = Math.min(
            activeIndex + 1,
            options.length - 1
        );

        highlightOption(activeIndex);
    }

    if (event.key === "ArrowUp" && options.length) {
        event.preventDefault();

        activeIndex = Math.max(activeIndex - 1, 0);
        highlightOption(activeIndex);
    }

    if (event.key === "Enter" && activeIndex >= 0) {
        event.preventDefault();

        const bird = activeOptions[activeIndex];

        if (bird) submitGuess(bird);
    }

    if (event.key === "Escape") {
        closeDropdown();
    }
});

document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".search-wrapper")) {
        closeDropdown();
    }
});

window.addEventListener("resize", () => {
    if (!dropdown.hidden) fitDropdown();
});

window.addEventListener("scroll", () => {
    if (!dropdown.hidden) fitDropdown();
}, true);

// HINTS

function renderHints() {
    hintButtons.forEach((button, index) => {
        const isGiveUp = button.dataset.hint === "give-up";
        const unlocked = isGiveUp || index < hintsUnlocked;

        button.disabled = !unlocked;
        button.classList.toggle("locked", !unlocked);
        button.classList.toggle("unlocked", unlocked);
    });

    if (hintsUnlocked === 0) {
        hintProgress.textContent =
            "Hints unlock after 3 incorrect guesses";
    } else if (hintsUnlocked < HINTS.length) {
        hintProgress.textContent =
            `${hintsUnlocked} of 4 hints unlocked`;
    } else {
        hintProgress.textContent = "All hints unlocked";
    }
}

// MODALS

function showModal(title, content) {
    modalTitle.textContent = title;
    modalBody.replaceChildren();

    if (typeof content === "string") {
        modalBody.textContent = content;
    } else if (content) {
        modalBody.appendChild(content);
    }

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modalClose.focus();
}

function closeModal() {
    modal.hidden = true;
    modalBody.replaceChildren();
    document.body.style.overflow = "";
}

modalClose.addEventListener("click", closeModal);
modalBackdrop.addEventListener("click", closeModal);

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.hidden) {
        closeModal();
    }
});

// SOUND HINT

function showSoundHint() {
    const audio = target.audios?.find(item => item.url);

    if (!audio) {
        showModal("Audio", "No audio available.");
        return;
    }

    const player = document.createElement("audio");
    player.className = "modal-audio";
    player.controls = true;
    player.src = audio.url;
    player.preload = "none";

    showModal("Audio", player);

    player.play().catch(() => {});
}

// SCIENTIFIC NAME HINT

function showScientificHint() {
    const name = document.createElement("p");

    name.className = "modal-scientific";
    name.textContent = target.scientific_name || "Unavailable";

    showModal("Scientific Name", name);
}

// PHOTO HINTS

function showImageHint(key, title) {
    const url = getImage(target, key);

    if (!url) {
        showModal(title, "No image is available.");
        return;
    }

    const wrapper = document.createElement("div");

    const image = document.createElement("img");
    image.className = "modal-image";
    image.src = url;
    image.alt = target.species_name;

    image.onerror = () => {
        image.alt = "Image could not be loaded.";
    };

    const caption = document.createElement("p");
    caption.className = "modal-caption";
    caption.textContent = getCaption(target, key);

    wrapper.append(image, caption);

    showModal(title, wrapper);
}

// HINT BUTTON EVENTS

hintButtons.forEach(button => {
    button.addEventListener("click", () => {
        if (button.disabled) return;

        switch (button.dataset.hint) {
            case "sound":
                showSoundHint();
                break;

            case "scientific":
                showScientificHint();
                break;

            case "alternate":
                showImageHint("image_3", "Alternate Photo");
                break;

            case "main":
                showImageHint("image_2", "Main Photo");
                break;
            
            case "give-up":
                if (confirm("Reveal answer?")) {
                    const answer = target.species_name;
                    submitGuess(target);
                }
                break;
        }
    });
});

// NEW GAME BUTTON

newGameButton.addEventListener("click", () => {
    const confirmed = confirm(
        "Start a new Birdle game? Your current guesses will be lost."
    );

    if (confirmed) startNewGame();
});

// INITIALIZE GAME

newGameButton.disabled = true;

await initialize();

});
