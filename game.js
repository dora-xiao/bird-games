
document.addEventListener("DOMContentLoaded", async () => {
    const game = document.body.dataset.game;

    if (!game) return;

    const storageKey = `${game}_current_bird`;

    const message = document.getElementById("game-message");
    const description = document.getElementById("game-description");
    const status = document.getElementById("game-status");
    const newGameButton = document.getElementById("new-game");

    let birds = [];
    let currentBird = null;

    newGameButton.disabled = true;

    // Load bird database
    async function loadBirds() {
        try {
            const response = await fetch("data/data.json");

            if (!response.ok) {
                throw new Error("Could not load data.json");
            }

            birds = await response.json();

            if (!Array.isArray(birds) || birds.length === 0) {
                throw new Error("No birds found in data.json");
            }

            // Restore existing game or initialize a new one
            const savedSpecies = localStorage.getItem(storageKey);

            if (savedSpecies) {
                currentBird = birds.find(
                    bird => bird.species_name === savedSpecies
                );
            }

            if (!currentBird) {
                startNewGame();
            } else {
                updateGame();
            }

            newGameButton.disabled = false;

        } catch (error) {
            console.error(error);

            message.textContent = "Something went wrong";
            description.textContent =
                "Unable to load the bird database. Please try again.";
            status.textContent = "";
        }
    }

    // Select a random bird
    function startNewGame() {
        if (birds.length === 0) return;

        const previousSpecies = currentBird?.species_name;

        let availableBirds = birds.filter(
            bird => bird.species_name !== previousSpecies
        );

        // If there is only one bird, allow it to be selected again
        if (availableBirds.length === 0) {
            availableBirds = birds;
        }

        const randomIndex = Math.floor(
            Math.random() * availableBirds.length
        );

        currentBird = availableBirds[randomIndex];

        // Save only the species name
        localStorage.setItem(
            storageKey,
            currentBird.species_name
        );

        updateGame();
    }

    // Update game interface
    function updateGame() {
        if (!currentBird) return;

        // Make the current bird available to game-specific logic
        window.currentBird = currentBird;

        message.textContent = "Game ready";
        description.textContent =
            "Your bird has been selected. Good luck!";

        status.textContent = "Game saved automatically.";
    }

    // New game button
    newGameButton.addEventListener("click", startNewGame);

    // Initialize
    await loadBirds();
});
