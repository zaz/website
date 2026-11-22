const de_obfuscate = email =>
	email.replace("...", "@").replace(/\.\.\./g, ".")

const init = () => {
	document.querySelectorAll('.eml').forEach( item =>
		item.outerHTML = de_obfuscate(item.outerHTML)
	)

    document.querySelectorAll('a.instant').forEach( item =>
		item.addEventListener('click', load_in_place)
    )
}


const load_in_place = function(event) {
    let href = this.getAttribute('href')
	fetch(href)
		.then(event.preventDefault())
		.then(response => response.text())
        .then(html => {
			const parser = new DOMParser()
            return parser.parseFromString(html, 'text/html')
			             .querySelector('main')
        })
		.then(main =>
            // replace the current <main>'s content with the fetched content
            document.querySelector('main').replaceWith(main)
        )
		.then(() => console.log("Loaded:", href))
		.then(() => history.pushState({}, "", href))
		.then(() => current_path = location.pathname)
		.then(init)
        .catch(error => {
            console.warn('Failed to load content via JavaScript:', error)
        })
}

// Back and forward reload the page they land on. Following a link to a
// #fragment on the same page also fires popstate; leave that to the browser.
let current_path = location.pathname
addEventListener("popstate", function() {
    if (location.pathname === current_path) return
    window.location = location.pathname
})

document.addEventListener('DOMContentLoaded', init);
