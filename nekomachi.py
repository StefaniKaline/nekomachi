#!/usr/bin/env python3
"""Abre o Nekomachi direto da pasta do repositório, sem instalar."""

import sys

if sys.version_info < (3, 11):
    sys.exit("O Nekomachi precisa do Python 3.11 ou mais novo. / Nekomachi needs Python 3.11 or newer.")

from nekomachi.servidor import main

if __name__ == "__main__":
    main()
