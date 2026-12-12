# Changelog

## 1.2.1 (2026-12-12)

- The view keeps its state when its tab is switched away and back.

## 1.2.0 (2026-11-01)

- Runs on Linux: installing kubectl or Helm uses their Linux releases, and its agent
  tools find its data there. Needs Deck 1.15.0.

## 1.1.2 (2026-10-30)

- A licence, this changelog, a README rewritten with a screenshot, and the permissions it uses
  declared. Built from its own lockfile.

## 1.1.1 (2026-10-25)

- Port-forwards come back after the plugin reloads

## 1.1.0 (2026-10-24)

- A change to Terminals from Kubernetes takes effect at once
- Kubectl debug runs with --profile=general, not the deprecated default
- Shell on a container with no shell offers a busybox debug container
- A setting for where Kubernetes' terminals open

## 1.0.0 (2026-10-22)

- The first version in Deck's plugin registry.
