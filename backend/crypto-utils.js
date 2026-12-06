const crypto = require('crypto')

// Save the salt alongside the scrypt output so each password has an independent hash.
// PHP: random_bytes(), bin2hex() and sodium_crypto_pwhash_scryptsalsa208sha256().
function hashPassword(password) {
    return new Promise((resolve, reject) => {
        const salt = crypto.randomBytes(16).toString('hex')
        crypto.scrypt(password, salt, 64, (err, derivedKey) => {
            if (err) return reject(err)
            resolve(`${salt}:${derivedKey.toString('hex')}`)
        })
    })
}

// The length check protects timingSafeEqual and handles records with an old or invalid format.
// PHP: explode(), preg_match(), hex2bin(), Sodium scrypt and hash_equals().
function verifyPassword(password, stored) {
    return new Promise((resolve, reject) => {
        const [salt, hash] = stored.split(':')
        if (!hash || !/^[a-f0-9]{128}$/.test(hash)) return resolve(false)
        crypto.scrypt(password, salt, 64, (err, derivedKey) => {
            if (err) return reject(err)
            resolve(crypto.timingSafeEqual(derivedKey, Buffer.from(hash, 'hex')))
        })
    })
}

module.exports = { hashPassword, verifyPassword }